// A single in-memory shard of the distributed cache. The hash ring assigns
// each key to exactly one shard, so this class is intentionally unaware of
// the ring or its siblings — it just stores key→value with a TTL.

interface ShardEntry {
  value: unknown;
  storedAt: number;
}

export class CacheShard {
  readonly shardId: string;
  private readonly store = new Map<string, ShardEntry>();
  private readonly ttlMs: number;
  private hits = 0;
  private misses = 0;

  constructor(shardId: string, ttlMs: number) {
    this.shardId = shardId;
    this.ttlMs = ttlMs;
  }

  get(key: string): unknown | null {
    const entry = this.store.get(key);
    if (!entry) {
      this.misses++;
      return null;
    }
    if (this.isExpired(entry)) {
      this.store.delete(key);
      this.misses++;
      return null;
    }
    this.hits++;
    return entry.value;
  }

  set(key: string, value: unknown): void {
    this.store.set(key, { value, storedAt: Date.now() });
  }

  has(key: string): boolean {
    const entry = this.store.get(key);
    if (!entry) return false;
    if (this.isExpired(entry)) {
      this.store.delete(key);
      return false;
    }
    return true;
  }

  delete(key: string): boolean {
    return this.store.delete(key);
  }

  clear(): void {
    this.store.clear();
  }

  get hitCount(): number {
    return this.hits;
  }

  get missCount(): number {
    return this.misses;
  }

  get entryCount(): number {
    return this.store.size;
  }

  private isExpired(entry: ShardEntry): boolean {
    return Date.now() - entry.storedAt > this.ttlMs;
  }
}
