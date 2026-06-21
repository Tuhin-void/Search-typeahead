import { LATENCY_SAMPLE_CAPACITY } from "../config/constants";

// Ring buffer of recent request latencies. Bounded capacity means percentile
// stats stay representative of recent behaviour without growing forever.

export class LatencyTracker {
  private readonly samples: number[] = [];
  private readonly capacity: number;
  private writeIdx = 0;
  private totalObserved = 0;

  constructor(capacity: number = LATENCY_SAMPLE_CAPACITY) {
    this.capacity = capacity;
  }

  observe(ms: number): void {
    this.totalObserved++;
    if (this.samples.length < this.capacity) {
      this.samples.push(ms);
    } else {
      this.samples[this.writeIdx] = ms;
      this.writeIdx = (this.writeIdx + 1) % this.capacity;
    }
  }

  snapshot(): { totalRequests: number; p50Ms: number; p95Ms: number; p99Ms: number } {
    if (this.samples.length === 0) {
      return { totalRequests: 0, p50Ms: 0, p95Ms: 0, p99Ms: 0 };
    }
    const sorted = [...this.samples].sort((a, b) => a - b);
    return {
      totalRequests: this.totalObserved,
      p50Ms: percentile(sorted, 0.5),
      p95Ms: percentile(sorted, 0.95),
      p99Ms: percentile(sorted, 0.99),
    };
  }
}

function percentile(sorted: number[], p: number): number {
  const idx = Math.min(sorted.length - 1, Math.floor(sorted.length * p));
  return sorted[idx];
}
