import { getDb } from "./database";
import { QueryIndex } from "../models/queryIndex";
import { ShardedCache } from "../cache/shardedCache";
import { TrendingService } from "../services/trendingService";
import { BATCH_INTERVAL, BATCH_SIZE } from "../config/constants";

interface BufferedDelta {
  totalDelta: number;
  recentDelta: number;
}

// Buffers POST /search submissions so the system writes through to SQLite at
// most every BATCH_INTERVAL, or sooner if the buffer hits BATCH_SIZE
// distinct queries.
//
// One flush, in order:
//   1. applies the deltas to the in-memory QueryIndex,
//   2. UPSERTs the rows in a single SQLite transaction,
//   3. invalidates every cached prefix of every touched query,
//   4. invalidates the trending TTL cache.
//
// The steps move together so the next request sees a consistent
// (index, database, cache) snapshot.

export class BatchBuffer {
  private readonly buffer = new Map<string, BufferedDelta>();
  private readonly index: QueryIndex;
  private readonly cache: ShardedCache;
  private readonly trending: TrendingService;
  private readonly flushIntervalMs: number;
  private readonly maxBatchSize: number;

  private flushHandle: ReturnType<typeof setInterval> | null = null;
  private totalSearches = 0;
  private totalRowsWritten = 0;

  constructor(
    index: QueryIndex,
    cache: ShardedCache,
    trending: TrendingService,
    flushIntervalMs: number = BATCH_INTERVAL,
    maxBatchSize: number = BATCH_SIZE,
  ) {
    this.index = index;
    this.cache = cache;
    this.trending = trending;
    this.flushIntervalMs = flushIntervalMs;
    this.maxBatchSize = maxBatchSize;
  }

  add(query: string): void {
    this.totalSearches++;
    const normalised = query.toLowerCase().trim();
    const existing = this.buffer.get(normalised);
    if (existing) {
      existing.totalDelta += 1;
      existing.recentDelta += 1;
    } else {
      this.buffer.set(normalised, { totalDelta: 1, recentDelta: 1 });
    }

    if (this.buffer.size >= this.maxBatchSize) {
      this.flush();
    }
  }

  flush(): void {
    if (this.buffer.size === 0) return;

    const snapshot = Array.from(this.buffer.entries());
    this.buffer.clear();

    this.applyToIndex(snapshot);
    this.persistToDb(snapshot);
    this.invalidateAffectedPrefixes(snapshot);
    this.trending.invalidate();

    this.totalRowsWritten += snapshot.length;
    console.log(`[batch] Flushed ${snapshot.length} unique queries`);
  }

  start(): void {
    if (this.flushHandle) return;
    this.flushHandle = setInterval(() => this.flush(), this.flushIntervalMs);
  }

  stop(): void {
    if (this.flushHandle) {
      clearInterval(this.flushHandle);
      this.flushHandle = null;
    }
    this.flush();
  }

  metrics(): {
    searches: number;
    rowsWritten: number;
    bufferSize: number;
    writeReduction: number;
  } {
    const reduction =
      this.totalSearches > 0
        ? ((this.totalSearches - this.totalRowsWritten) / this.totalSearches) * 100
        : 0;
    return {
      searches: this.totalSearches,
      rowsWritten: this.totalRowsWritten,
      bufferSize: this.buffer.size,
      writeReduction: Math.round(reduction * 100) / 100,
    };
  }

  private applyToIndex(snapshot: Array<[string, BufferedDelta]>): void {
    for (const [query, delta] of snapshot) {
      this.index.applyDelta(query, delta.totalDelta, delta.recentDelta);
    }
  }

  private persistToDb(snapshot: Array<[string, BufferedDelta]>): void {
    const db = getDb();
    const upsert = db.prepare(`
      INSERT INTO queries (query, total_count, recent_count, last_searched_at)
      VALUES (?, ?, ?, datetime('now'))
      ON CONFLICT(query) DO UPDATE SET
        total_count = total_count + excluded.total_count,
        recent_count = recent_count + excluded.recent_count,
        last_searched_at = excluded.last_searched_at
    `);
    const tx = db.transaction(() => {
      for (const [query, delta] of snapshot) {
        upsert.run(query, delta.totalDelta, delta.recentDelta);
      }
    });
    tx();
  }

  // Every cached suggestion list whose prefix is a prefix of `query` may now
  // be stale. Deleting both rank modes is cheap (string ops + Map deletes)
  // and avoids returning outdated counts to the next /suggest call.
  private invalidateAffectedPrefixes(snapshot: Array<[string, BufferedDelta]>): void {
    for (const [query] of snapshot) {
      for (let len = 1; len <= query.length; len++) {
        const prefix = query.slice(0, len);
        this.cache.delete(`suggest:${prefix}:basic`);
        this.cache.delete(`suggest:${prefix}:trending`);
      }
    }
  }
}
