// Single source of tunables. Anything that might want to change without
// rereading business logic lives here. All time values are milliseconds.

// HTTP
export const PORT = 3000;

// Result sizes
export const TOP_K = 10;            // suggestions returned per /suggest call
export const TRENDING_TOP_K = 20;   // items returned by /trending

// Sharded in-memory cache
export const CACHE_TTL = 60_000;    // per-entry lifetime in the shard
export const CACHE_NODE_COUNT = 3;  // physical shards
export const VNODES_PER_NODE = 10;  // virtual nodes per shard on the ring
export const CACHE_NODE_IDS = Array.from(
  { length: CACHE_NODE_COUNT },
  (_, i) => `cache-node-${i + 1}`,
);

// Lightweight TTL cache wrapping the /trending response so repeated polls
// don't re-sort the whole index for each caller.
export const TRENDING_TTL = 5_000;

// Batch writer
export const BATCH_INTERVAL = 5_000;  // flush cadence
export const BATCH_SIZE = 100;        // flush threshold (unique queries)

// Recency decay. Halving the recent_count column on this cadence gives a
// trending boost an effective half-life of HALF_LIFE — a one-off spike
// fades out after a few halvings (256 → 0 in ~8 halvings).
export const HALF_LIFE = 60 * 60 * 1000;
export const RECENCY_WEIGHT = 10;

// Latency tracker keeps the most recent N samples for p50/p95/p99.
export const LATENCY_SAMPLE_CAPACITY = 1_000;
