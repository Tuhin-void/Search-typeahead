import { RECENCY_WEIGHT } from "../config/constants";
import { QueryRecord } from "../models/queryIndex";

export type RankMode = "basic" | "trending";

export interface BasicSuggestion {
  query: string;
  count: number;
}

export interface TrendingSuggestion extends BasicSuggestion {
  score: number;
}

export type RankedSuggestion = BasicSuggestion | TrendingSuggestion;

// Basic ranking: pure all-time popularity.
//   score(r) = r.totalCount
//
// Trending ranking: blend of historical popularity and recent activity.
//   score(r) = r.totalCount + RECENCY_WEIGHT * r.recentCount
//
// Why this formula
//   - It stays additive so we can sort in one pass without floating point.
//   - RECENCY_WEIGHT > 1 lets a small recent spike outrun much larger
//     historical winners — this is what makes "trending" feel responsive.
//   - The hourly decay job (recent_count /= 2) prevents a one-time spike
//     from dominating forever; after about 8 silent hours it fades to zero
//     and the ordering collapses back to basic ranking.
//
// Trade-offs vs. alternatives
//   - Time-decayed exponential (exp(-Δt / τ)) gives a smoother fade but
//     needs a "last seen" timestamp and floating-point math per row.
//   - Per-window rate (searches in last 5 min) reacts faster but is volatile
//     and ignores the deep popularity tail.
//   - The constant 10 is a calibration knob: too high and trending becomes
//     a noise channel, too low and it never visibly differs from basic.

const RANKERS: Record<RankMode, (r: QueryRecord) => number> = {
  basic: (r) => r.totalCount,
  trending: (r) => r.totalCount + RECENCY_WEIGHT * r.recentCount,
};

export function rankAndLimit(
  records: QueryRecord[],
  mode: RankMode,
  limit: number,
): RankedSuggestion[] {
  const scoreFn = RANKERS[mode];

  // Partial sort by full sort + slice. For the limits we care about (10-20)
  // and the prefix sizes we expect (a few hundred), full sort is simpler than
  // a quickselect and the difference is negligible.
  const sorted = [...records].sort((a, b) => scoreFn(b) - scoreFn(a));
  const top = sorted.slice(0, limit);

  if (mode === "trending") {
    return top.map((r) => ({
      query: r.query,
      count: r.totalCount,
      score: scoreFn(r),
    }));
  }
  return top.map((r) => ({ query: r.query, count: r.totalCount }));
}

export function trendingScore(r: QueryRecord): number {
  return RANKERS.trending(r);
}

export function parseRankMode(raw: string | undefined): RankMode {
  return raw === "trending" ? "trending" : "basic";
}
