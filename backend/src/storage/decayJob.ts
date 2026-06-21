import { getDb } from "./database";
import { QueryIndex } from "../models/queryIndex";
import { ShardedCache } from "../cache/shardedCache";
import { TrendingService } from "../services/trendingService";
import { HALF_LIFE } from "../config/constants";

// Periodic recency decay. Halves recent_count for every record that still has
// one (in both SQLite and the in-memory index), then drops every cached
// suggestion list and the trending cache because nearly every score has
// shifted by one bit.

export class DecayJob {
  private readonly index: QueryIndex;
  private readonly cache: ShardedCache;
  private readonly trending: TrendingService;
  private handle: ReturnType<typeof setInterval> | null = null;

  constructor(index: QueryIndex, cache: ShardedCache, trending: TrendingService) {
    this.index = index;
    this.cache = cache;
    this.trending = trending;
  }

  start(intervalMs: number = HALF_LIFE): void {
    if (this.handle) return;
    this.handle = setInterval(() => this.runOnce(), intervalMs);
  }

  stop(): void {
    if (this.handle) {
      clearInterval(this.handle);
      this.handle = null;
    }
  }

  runOnce(): void {
    const db = getDb();
    const result = db
      .prepare("UPDATE queries SET recent_count = recent_count / 2 WHERE recent_count > 0")
      .run();
    const touched = this.index.halveAllRecentCounts();
    this.cache.clear();
    this.trending.invalidate();
    console.log(
      `[decay] Halved recent_count for ${result.changes} DB rows / ${touched} in-memory records`,
    );
  }
}
