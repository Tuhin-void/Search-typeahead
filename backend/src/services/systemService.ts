import { QueryIndex } from "../models/queryIndex";
import { ShardedCache } from "../cache/shardedCache";
import { BatchBuffer } from "../storage/batchBuffer";
import { LatencyTracker } from "../utils/latencyTracker";

// Aggregates everything the UI's metrics panel and footer want to display.

export class SystemService {
  constructor(
    private readonly index: QueryIndex,
    private readonly cache: ShardedCache,
    private readonly buffer: BatchBuffer,
    private readonly suggestLatency: LatencyTracker,
  ) {}

  metrics() {
    return {
      suggest: this.suggestLatency.snapshot(),
      cache: this.cache.stats(),
      batch: this.buffer.metrics(),
      dataset: {
        size: this.index.size(),
      },
    };
  }
}
