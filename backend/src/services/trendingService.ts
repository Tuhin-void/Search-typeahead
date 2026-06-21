import { QueryIndex } from "../models/queryIndex";
import { trendingScore } from "../ranking/ranker";
import { TRENDING_TOP_K, TRENDING_TTL } from "../config/constants";

export interface TrendingItem {
  query: string;
  totalCount: number;
  recentCount: number;
  score: number;
}

// Top-N trending queries across the entire dataset.
//
// Sorting 200k records is fast (tens of ms) but the /trending endpoint is
// polled by the UI every few seconds. Caching the result for TRENDING_TTL ms
// turns a steady stream of identical sorts into one sort per window.

export class TrendingService {
  private readonly index: QueryIndex;
  private cached: { items: TrendingItem[]; expiresAt: number } | null = null;

  constructor(index: QueryIndex) {
    this.index = index;
  }

  top(limit: number = TRENDING_TOP_K): TrendingItem[] {
    if (this.cached && this.cached.expiresAt > Date.now()) {
      return this.cached.items.slice(0, limit);
    }
    const items = this.computeTop(Math.max(limit, TRENDING_TOP_K));
    this.cached = { items, expiresAt: Date.now() + TRENDING_TTL };
    return items.slice(0, limit);
  }

  // Invalidate explicitly when underlying counts change in a way the cache
  // would otherwise hide for TRENDING_TTL ms (e.g. after a decay cycle).
  invalidate(): void {
    this.cached = null;
  }

  private computeTop(limit: number): TrendingItem[] {
    const scored: TrendingItem[] = [];
    for (const rec of this.index.all()) {
      scored.push({
        query: rec.query,
        totalCount: rec.totalCount,
        recentCount: rec.recentCount,
        score: trendingScore(rec),
      });
    }
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, limit);
  }
}
