import { QueryTrie } from "./trie";

export interface QueryRecord {
  query: string;
  totalCount: number;
  recentCount: number;
}

// Composition of two structures that together act as the in-memory source of
// truth for query data:
//   - Map<query, QueryRecord>  → O(1) read/write of counts for a known query.
//   - QueryTrie                → O(prefix length) prefix listing.
//
// SQLite is the durable backing store. Boot loads every row into this index,
// requests read from here, and the batch buffer writes through to both
// structures and the database when it flushes.
export class QueryIndex {
  private readonly records = new Map<string, QueryRecord>();
  private readonly trie = new QueryTrie();

  // Absolute set, used at boot when hydrating from SQLite.
  load(query: string, totalCount: number, recentCount: number): void {
    const existing = this.records.get(query);
    if (existing) {
      existing.totalCount = totalCount;
      existing.recentCount = recentCount;
      return;
    }
    this.records.set(query, { query, totalCount, recentCount });
    this.trie.insert(query);
  }

  // Incremental update, used by the batch buffer on flush.
  applyDelta(query: string, totalDelta: number, recentDelta: number): void {
    const existing = this.records.get(query);
    if (existing) {
      existing.totalCount += totalDelta;
      existing.recentCount += recentDelta;
      return;
    }
    this.records.set(query, {
      query,
      totalCount: totalDelta,
      recentCount: recentDelta,
    });
    this.trie.insert(query);
  }

  findByPrefix(prefix: string): QueryRecord[] {
    const queries = this.trie.collect(prefix);
    const out: QueryRecord[] = [];
    for (const q of queries) {
      const rec = this.records.get(q);
      if (rec) out.push(rec);
    }
    return out;
  }

  // /trending sorts this iterable on demand instead of maintaining a
  // separate global ranking structure.
  all(): IterableIterator<QueryRecord> {
    return this.records.values();
  }

  halveAllRecentCounts(): number {
    let touched = 0;
    for (const rec of this.records.values()) {
      if (rec.recentCount > 0) {
        rec.recentCount = Math.floor(rec.recentCount / 2);
        touched++;
      }
    }
    return touched;
  }

  size(): number {
    return this.records.size;
  }
}
