import { HashRing } from "./hashRing";
import { CacheShard } from "./cacheShard";
import { CACHE_NODE_IDS, CACHE_TTL, VNODES_PER_NODE } from "../config/constants";

export interface CacheStats {
  hits: number;
  misses: number;
  hitRate: number;
  nodeCount: number;
  perNode: Array<{ shardId: string; entries: number; hits: number; misses: number }>;
}

// Distributed cache facade. The hash ring decides which shard owns a key;
// each shard is a plain in-memory store with TTL.
//
// Public methods normalise the key (lowercase + trim) so callers that lower-
// case their input and callers that don't end up on the same shard for the
// same logical key.
export class ShardedCache {
  private readonly ring: HashRing;
  private readonly shards = new Map<string, CacheShard>();

  constructor(
    shardIds: string[] = CACHE_NODE_IDS,
    ttlMs: number = CACHE_TTL,
    vnodesPerShard: number = VNODES_PER_NODE,
  ) {
    this.ring = new HashRing(shardIds, vnodesPerShard);
    for (const id of shardIds) {
      this.shards.set(id, new CacheShard(id, ttlMs));
    }
  }

  get(key: string): unknown | null {
    return this.shardFor(key).get(this.normalise(key));
  }

  set(key: string, value: unknown): void {
    this.shardFor(key).set(this.normalise(key), value);
  }

  delete(key: string): boolean {
    return this.shardFor(key).delete(this.normalise(key));
  }

  has(key: string): boolean {
    return this.shardFor(key).has(this.normalise(key));
  }

  // Invalidates every shard — used by the decay job because nearly every
  // cached top-K could shift after a global recent_count update.
  clear(): void {
    for (const shard of this.shards.values()) shard.clear();
  }

  // Used by /cache/debug to show which shard owns a prefix.
  routingDebug(prefix: string): { prefix: string; node: string; cacheHit: boolean } {
    const normalisedPrefix = this.normalise(prefix);
    const key = `suggest:${normalisedPrefix}:basic`;
    const shard = this.shardFor(key);
    return {
      prefix,
      node: shard.shardId,
      cacheHit: shard.has(this.normalise(key)),
    };
  }

  stats(): CacheStats {
    let hits = 0;
    let misses = 0;
    const perNode = [] as CacheStats["perNode"];
    for (const shard of this.shards.values()) {
      hits += shard.hitCount;
      misses += shard.missCount;
      perNode.push({
        shardId: shard.shardId,
        entries: shard.entryCount,
        hits: shard.hitCount,
        misses: shard.missCount,
      });
    }
    const total = hits + misses;
    return {
      hits,
      misses,
      hitRate: total > 0 ? hits / total : 0,
      nodeCount: this.shards.size,
      perNode,
    };
  }

  nodeCount(): number {
    return this.shards.size;
  }

  private shardFor(key: string): CacheShard {
    const shardId = this.ring.routeKey(this.normalise(key));
    const shard = this.shards.get(shardId);
    if (!shard) {
      throw new Error(`Hash ring returned unknown shard: ${shardId}`);
    }
    return shard;
  }

  private normalise(key: string): string {
    return key.toLowerCase().trim();
  }
}
