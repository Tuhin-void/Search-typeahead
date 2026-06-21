import { QueryIndex } from "../models/queryIndex";
import { ShardedCache } from "../cache/shardedCache";
import { rankAndLimit, RankMode, RankedSuggestion } from "../ranking/ranker";
import { TOP_K } from "../config/constants";

// Read path for /suggest:
//   cache.get(key) ?? rank(index.findByPrefix(prefix))
// On a miss, the freshly computed list is cached under the same key so the
// next request (often the same prefix typed again or a peer's request) is a
// single Map lookup.

export class SuggestService {
  private readonly index: QueryIndex;
  private readonly cache: ShardedCache;

  constructor(index: QueryIndex, cache: ShardedCache) {
    this.index = index;
    this.cache = cache;
  }

  suggest(rawPrefix: string, mode: RankMode): RankedSuggestion[] {
    const prefix = rawPrefix.toLowerCase().trim();
    if (!prefix) return [];

    const key = `suggest:${prefix}:${mode}`;
    const cached = this.cache.get(key) as RankedSuggestion[] | null;
    if (cached) return cached;

    const records = this.index.findByPrefix(prefix);
    const ranked = rankAndLimit(records, mode, TOP_K);
    this.cache.set(key, ranked);
    return ranked;
  }
}
