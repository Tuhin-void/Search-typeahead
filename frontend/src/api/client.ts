// Typed wrappers around the backend HTTP API. Centralising the fetch calls
// here keeps components free of URLs and shapes them against a single source
// of truth.

export type RankMode = "basic" | "trending";

export interface Suggestion {
  query: string;
  count: number;
  score?: number;
}

export interface TrendingItem {
  query: string;
  totalCount: number;
  recentCount: number;
  score: number;
}

export interface Metrics {
  suggest: {
    totalRequests: number;
    p50Ms: number;
    p95Ms: number;
    p99Ms: number;
  };
  cache: {
    hits: number;
    misses: number;
    hitRate: number;
    nodeCount: number;
    perNode: Array<{
      shardId: string;
      entries: number;
      hits: number;
      misses: number;
    }>;
  };
  batch: {
    searches: number;
    rowsWritten: number;
    bufferSize: number;
    writeReduction: number;
  };
  dataset: {
    size: number;
  };
}

async function asJson<T>(promise: Promise<Response>): Promise<T> {
  const res = await promise;
  if (!res.ok) {
    throw new Error(`Request failed: ${res.status} ${res.statusText}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  suggest(prefix: string, mode: RankMode, signal?: AbortSignal): Promise<Suggestion[]> {
    const url = `/suggest?q=${encodeURIComponent(prefix)}&rank=${mode}`;
    return asJson<Suggestion[]>(fetch(url, { signal }));
  },

  submitSearch(query: string): Promise<{ message: string }> {
    return asJson(
      fetch("/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query }),
      }),
    );
  },

  trending(): Promise<TrendingItem[]> {
    return asJson<TrendingItem[]>(fetch("/trending"));
  },

  metrics(): Promise<Metrics> {
    return asJson<Metrics>(fetch("/metrics"));
  },
};
