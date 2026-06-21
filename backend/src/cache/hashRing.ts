import crypto from "crypto";

// Consistent hash ring used by ShardedCache to map a key to a shard.
//
// Each physical shard is placed on the ring `vnodesPerNode` times under
// different virtual labels. This is the standard trick for evening out the
// key distribution: with one position per shard a single shard would own a
// large arc of the ring; with many virtual positions the arcs interleave and
// keys spread roughly evenly.
//
// Lookup walks the (sorted) ring and picks the first virtual node whose hash
// is >= the key's hash, wrapping around to the smallest hash if the key sits
// past the last position.

interface VirtualNode {
  hash: number;
  shardId: string;
}

export class HashRing {
  private virtualNodes: VirtualNode[] = [];
  private readonly shards = new Set<string>();
  private readonly vnodesPerNode: number;

  constructor(shardIds: string[], vnodesPerNode: number) {
    this.vnodesPerNode = vnodesPerNode;
    for (const id of shardIds) this.addShard(id);
  }

  addShard(shardId: string): void {
    if (this.shards.has(shardId)) return;
    this.shards.add(shardId);

    for (let i = 0; i < this.vnodesPerNode; i++) {
      this.virtualNodes.push({
        hash: this.hash(`${shardId}#vnode-${i}`),
        shardId,
      });
    }
    this.virtualNodes.sort((a, b) => a.hash - b.hash);
  }

  removeShard(shardId: string): void {
    if (!this.shards.has(shardId)) return;
    this.shards.delete(shardId);
    this.virtualNodes = this.virtualNodes.filter((v) => v.shardId !== shardId);
  }

  routeKey(key: string): string {
    if (this.virtualNodes.length === 0) {
      throw new Error("Hash ring has no shards");
    }
    const keyHash = this.hash(key);
    for (const vnode of this.virtualNodes) {
      if (vnode.hash >= keyHash) return vnode.shardId;
    }
    return this.virtualNodes[0].shardId;
  }

  listShards(): string[] {
    return Array.from(this.shards);
  }

  ringSize(): number {
    return this.virtualNodes.length;
  }

  // Truncating MD5 to 32 bits is enough for an in-memory ring; we don't need
  // cryptographic strength here, just a well-spread number.
  private hash(input: string): number {
    const hex = crypto.createHash("md5").update(input).digest("hex");
    return parseInt(hex.substring(0, 8), 16);
  }
}
