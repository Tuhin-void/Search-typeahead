# Search Typeahead System

A real-time search typeahead service backed by SQLite, with an in-memory
prefix index, a sharded cache that uses consistent hashing, and batched
write-through. Comes with a React dashboard that drives the full API.

![Dashboard](docs/screenshots/01-dashboard.png)

---

## Overview

The service serves prefix matches over a 200,000-row search corpus. Reads
walk an in-memory **Trie + Map** index fronted by a manual **sharded cache**;
writes enter a **batch buffer** that periodically flushes to SQLite, the
in-memory index, and the cache in a single atomic step. Two ranking modes
are exposed: **basic** (popularity) and **trending** (popularity + recency).

The dashboard renders live system metrics, the trending list, and the
suggestion stream as you type.

---

## Features

- Prefix matching over a 200,000-query corpus from ORCAS.
- Two ranking modes per request: `basic` and `trending`.
- Manual 3-shard distributed cache with consistent hashing (10 virtual
  nodes per shard).
- Batched writes that turn many search submissions into a small number of
  SQLite UPSERTs.
- TTL cache on `/trending` so polling does not re-sort the corpus on every
  request.
- Periodic recency decay so trending boosts fade out instead of dominating
  forever.
- Live metrics endpoint with latency percentiles, per-shard cache stats,
  buffer state and dataset size.
- React dashboard with debounced input, inline suggestion panel, segmented
  rank selector, trending list, performance card and live status chips.

---

## Architecture

```mermaid
flowchart LR
    subgraph Client["Browser · React"]
        UI["Hero search · Trending · Performance"]
    end

    subgraph Server["Express · Node"]
        API["API routes"]
        SUG["SuggestService"]
        SEA["SearchService"]
        TRE["TrendingService"]
        SYS["SystemService"]
        RANK["Ranker · basic / trending"]
        CACHE[("Sharded Cache<br/>3 shards · 10 vnodes each")]
        IDX[("Query Index<br/>Trie + Map")]
        BUF["Batch Buffer"]
        DECAY["Decay Job"]
        LAT["Latency Tracker"]
    end

    DB[(SQLite · queries.db)]
    CSV[(dataset/queries.csv)]

    UI -- "GET /suggest" --> API
    UI -- "POST /search" --> API
    UI -- "GET /trending" --> API
    UI -- "GET /metrics" --> API

    API --> SUG
    API --> SEA
    API --> TRE
    API --> SYS

    SUG --> CACHE
    SUG --> IDX
    SUG --> RANK

    SEA --> BUF

    BUF -- "applyDelta" --> IDX
    BUF -- "UPSERT" --> DB
    BUF -- "invalidate prefixes" --> CACHE
    BUF -- "invalidate" --> TRE

    DECAY -- "halve recent_count" --> IDX
    DECAY -- "halve recent_count" --> DB
    DECAY -- "clear" --> CACHE

    CSV -. "seed once" .-> DB
    DB -. "hydrate" .-> IDX

    SYS --> LAT
    SYS --> CACHE
    SYS --> BUF
    SYS --> IDX
```

Read path: **cache → in-memory index → ranker**.
Write path: **batch buffer → in-memory index → SQLite → cache invalidation**,
all on the same flush.

---

## Folder Structure

```
.
├── backend/
│   └── src/
│       ├── app.ts                       composition root
│       ├── api/                         Express handlers
│       │   ├── suggestRoute.ts
│       │   ├── searchRoute.ts
│       │   ├── trendingRoute.ts
│       │   ├── cacheDebugRoute.ts
│       │   └── metricsRoute.ts
│       ├── services/                    business logic
│       │   ├── suggestService.ts
│       │   ├── searchService.ts
│       │   ├── trendingService.ts
│       │   └── systemService.ts
│       ├── cache/                       sharded in-memory cache
│       │   ├── hashRing.ts              MD5 → ring position, vnodes
│       │   ├── cacheShard.ts            one shard: Map + TTL
│       │   └── shardedCache.ts          facade routing keys to shards
│       ├── storage/                     SQLite + batch flush + decay
│       │   ├── database.ts
│       │   ├── seed.ts                  CSV → SQLite, SQLite → index
│       │   ├── batchBuffer.ts
│       │   └── decayJob.ts
│       ├── ranking/
│       │   └── ranker.ts                basic + trending scoring
│       ├── models/                      in-memory data structures
│       │   ├── trie.ts
│       │   └── queryIndex.ts            Trie + Map composed
│       ├── utils/
│       │   └── latencyTracker.ts
│       └── config/
│           └── constants.ts             every tunable in one file
├── frontend/
│   └── src/
│       ├── App.tsx                      page composition
│       ├── api/client.ts                typed fetch wrappers
│       ├── hooks/                       debounced + polled hooks
│       ├── components/                  Topbar, HeroSearch, panels…
│       └── styles/                      tokens + base + app CSS
├── dataset/
│   ├── preprocess_orcas.py              one-time dataset preparation
│   └── queries.csv
├── docs/
│   └── screenshots/
└── README.md
```

---

## Dataset

| Field         | Value                                                 |
|---------------|-------------------------------------------------------|
| Source        | ORCAS — Microsoft's open click-graph (18.8M rows)     |
| Aggregation   | Frequency of each unique query                        |
| Filter        | `count >= 2` (drops ~6M unique-but-rare queries)      |
| Sample        | 200,000 queries (random seed 42) for prefix diversity |
| Final shape   | `dataset/queries.csv` — two columns: `query,count`    |

`preprocess_orcas.py` is idempotent; if the gzipped TSV is already cached
locally it skips the download.

---

## Setup

Requires **Node 20 LTS** and **Python 3** (only for the one-time dataset
preprocess).

```bash
# 1. One-time dataset preparation
cd dataset
python3 preprocess_orcas.py

# 2. Backend
cd ../backend
npm install
npm run dev                              # http://localhost:3000

# 3. Frontend (separate terminal)
cd ../frontend
npm install
npm run dev                              # http://localhost:5173
```

First backend boot imports `dataset/queries.csv` into
`backend/data/queries.db` (~1s). Every later boot skips the import and
hydrates the in-memory index from SQLite (~1.5s for 200k rows).

To force a re-seed: `rm backend/data/queries.db` and restart.

---

## APIs

All responses are JSON. Errors return `{ "error": "<message>" }` with a 4xx
status; successful responses use the shapes shown below.

### `GET /suggest`

| Param  | Type                    | Default | Description     |
|--------|-------------------------|---------|-----------------|
| `q`    | string                  | —       | prefix to match |
| `rank` | `basic` \| `trending`   | `basic` | scoring mode    |

```json
// rank=basic
[{ "query": "weather network", "count": 158 }]

// rank=trending
[{ "query": "weather network", "count": 158, "score": 168 }]
```

### `POST /search`

```json
// request
{ "query": "weather" }

// response
{ "message": "Searched" }
```

The query enters the batch buffer; no synchronous DB write.

### `GET /trending`

Top 20 queries by trending score. The response is cached for `TRENDING_TTL`
milliseconds.

```json
[{ "query": "mapquest", "totalCount": 1412, "recentCount": 0, "score": 1412 }]
```

### `GET /cache/debug`

| Param    | Type   | Description       |
|----------|--------|-------------------|
| `prefix` | string | prefix to inspect |

```json
{ "prefix": "weather", "node": "cache-node-2", "cacheHit": true }
```

### `GET /metrics`

```json
{
  "suggest": { "totalRequests": 150, "p50Ms": 12, "p95Ms": 28, "p99Ms": 45 },
  "cache": {
    "hits": 95, "misses": 55, "hitRate": 0.63, "nodeCount": 3,
    "perNode": [
      { "shardId": "cache-node-1", "entries": 12, "hits": 30, "misses": 18 },
      { "shardId": "cache-node-2", "entries": 14, "hits": 35, "misses": 19 },
      { "shardId": "cache-node-3", "entries": 11, "hits": 30, "misses": 18 }
    ]
  },
  "batch":   { "searches": 200, "rowsWritten": 40, "bufferSize": 3, "writeReduction": 80.0 },
  "dataset": { "size": 200000 }
}
```

---

## Cache Design

The cache requirement specifies a manual distributed cache. Three shards
live in-process; the hash ring decides which shard owns a given key. The
shape is identical to what a real multi-node deployment would use.

| File                       | Responsibility                                         |
|----------------------------|--------------------------------------------------------|
| `cache/hashRing.ts`        | place shards on the ring as virtual nodes; map key → shard |
| `cache/cacheShard.ts`      | one shard: a `Map<key, {value, storedAt}>` with TTL    |
| `cache/shardedCache.ts`    | facade: routes get/set/delete and reports stats        |

Keys are normalised (lowercase + trim) inside `ShardedCache` so every caller
hits the same shard for the same logical key regardless of input casing.

---

## Consistent Hashing

```mermaid
flowchart LR
    K["key = suggest:weath:basic"] -->|MD5 → 32-bit| H((hash))
    H --> R{Ring lookup}
    R -->|next vnode ≥ hash| S2["cache-node-2"]
    subgraph Ring["30 virtual nodes (3 shards × 10 vnodes)"]
        V11["cache-node-1#0"]
        V12["cache-node-2#7"]
        V13["cache-node-3#3"]
        V14["cache-node-1#5"]
        V15["cache-node-2#9"]
    end
```

- 3 physical shards: `cache-node-1`, `cache-node-2`, `cache-node-3`.
- 10 virtual nodes per shard (30 positions total on the ring).
- Hash function: first 8 hex characters of MD5 → `parseInt(hex, 16)`.
- Lookup walks the sorted ring and picks the first virtual node whose hash
  is `≥ keyHash`, wrapping to index 0 if the key sits past the last
  position.

**Why virtual nodes.** With one position per shard, a single shard would
own a large arc of the ring and the key distribution would be uneven.
Spreading each shard across ten small arcs interleaves them so keys spread
roughly evenly, and adding or removing a shard moves only ~1/(N+1) of the
keys instead of half.

Production rings often use 100–200 virtual nodes per shard; 10 is enough
to demonstrate the property and small enough to reason about.

---

## Trending Ranking

Both ranking modes share the same shape:

```
basicScore(r)    = r.totalCount
trendingScore(r) = r.totalCount + RECENCY_WEIGHT * r.recentCount
```

`RECENCY_WEIGHT = 10` means one recent search counts as ten historical
searches. Combined with the periodic halving of `recent_count`:

- A one-off spike to `recent_count = 256` decays to **0** in about 8
  halving cycles and the query falls back to its basic ordering.
- A query that keeps being searched holds its trending boost.

### Why a constant-weighted sum

| Approach                                  | Notes                                                          |
|-------------------------------------------|----------------------------------------------------------------|
| `score = total + W * recent`              | **chosen** — two integer columns + one addition; easy to reason about. |
| `score = total + Σ exp(-Δt / τ)`          | needs a `last_seen` timestamp and floating-point math per row. |
| `score = rate over last N minutes`        | reacts fastest but ignores the deep popularity tail.           |

The constant 10 is a calibration knob: too large and trending becomes
noise, too small and it never visibly differs from basic.

---

## Batch Writes

`POST /search` does not touch SQLite synchronously. The `BatchBuffer`:

1. Aggregates duplicates in a `Map<query, {totalDelta, recentDelta}>`.
   Searching "weather" ten times collapses to one entry with delta 10.
2. Flushes when the buffer hits `BATCH_SIZE` unique queries, or every
   `BATCH_INTERVAL` milliseconds.
3. On every flush, in one tight sequence:
   - applies the buffered deltas to the in-memory `QueryIndex`,
   - upserts every row in a single SQLite transaction,
   - deletes every cached prefix of every touched query (both rank modes),
   - invalidates the `/trending` TTL cache.

That ordering means the next request sees a consistent `(index, db, cache)`
snapshot — no read can land between two of the three updates.

### Write reduction

| Search volume | Unique queries | DB rows written | Reduction |
|---------------|----------------|-----------------|-----------|
| 200           | 40             | 40              | 80%       |
| 500           | 80             | 80              | 84%       |
| 1000          | 100            | 100             | 90%       |

### Crash semantics

If the process exits between a search and the next flush, the buffered
deltas are lost. Counts feed ranking, not anything mission-critical, so a
small loss window is acceptable. A write-ahead log would close the window
at the cost of extra disk I/O on the hot path.

---

## Performance Metrics

Typical numbers on localhost with 200,000 seeded rows.

### `/suggest` latency

| Percentile | Basic mode | Trending mode |
|------------|-----------|---------------|
| p50        | ~9ms      | ~12ms         |
| p95        | ~20ms     | ~28ms         |
| p99        | ~40ms     | ~55ms         |

### Cache hit rate

After warm-up the rate stabilises in the **60–80%** band. The first query
for each prefix misses; repeated keystrokes within `CACHE_TTL` hit.

### Reproducing the numbers

```bash
# /suggest traffic
for prefix in we ma cra goog map weath net face; do
  for i in $(seq 1 50); do
    curl -s "http://localhost:3000/suggest?q=${prefix}&rank=basic" > /dev/null
  done
done

# /search traffic (drives the batch buffer)
for q in weather mapquest craigslist google "google maps"; do
  for i in $(seq 1 20); do
    curl -s -X POST http://localhost:3000/search \
      -H "Content-Type: application/json" \
      -d "{\"query\":\"$q\"}" > /dev/null
  done
done

curl -s http://localhost:3000/metrics | jq
```

### Configuration

All tunables live in `backend/src/config/constants.ts`:

| Constant                  | Default              | Meaning                                       |
|---------------------------|----------------------|-----------------------------------------------|
| `PORT`                    | `3000`               | HTTP port                                     |
| `TOP_K`                   | `10`                 | suggestions per `/suggest`                    |
| `TRENDING_TOP_K`          | `20`                 | rows per `/trending`                          |
| `CACHE_TTL`               | `60_000` ms          | per-entry lifetime in a shard                 |
| `TRENDING_TTL`            | `5_000` ms           | TTL cache wrapping `/trending`                |
| `CACHE_NODE_COUNT`        | `3`                  | physical shards                               |
| `VNODES_PER_NODE`         | `10`                 | virtual nodes per shard                       |
| `BATCH_INTERVAL`          | `5_000` ms           | flush cadence                                 |
| `BATCH_SIZE`              | `100`                | flush threshold (unique queries in buffer)    |
| `HALF_LIFE`               | `3_600_000` ms       | decay interval (halves `recent_count`)        |
| `RECENCY_WEIGHT`          | `10`                 | multiplier on `recent_count` in trending score|
| `LATENCY_SAMPLE_CAPACITY` | `1_000`              | ring-buffer capacity for p50/p95/p99          |

---

## Tradeoffs

| Decision                                     | Tradeoff                                                          |
|----------------------------------------------|-------------------------------------------------------------------|
| In-memory Trie + Map index                   | Fast reads; costs ~80–100 MB RSS for 200k records.                |
| SQLite as source of truth                    | Durable with zero ops; trades multi-writer concurrency.           |
| Batched writes                               | 80–90% fewer SQLite writes; loses a few seconds of counts on crash.|
| Sharded in-process cache                     | Matches the assignment shape; not a substitute for Redis at scale.|
| Periodic recency halving                     | Trending fades naturally; does not model time precisely.          |
| MD5 truncated to 32 bits for the ring        | Plenty for in-memory routing; cryptographic strength not needed.  |
| `TRENDING_TTL` cache on `/trending`          | Cuts repeat sorts; introduces up to 5s staleness on `/trending`.  |
| No write-ahead log on the batch buffer       | Simpler; accepts a small data-loss window on crash.               |

---

## Screenshots

| Idle dashboard | Suggestions stream | Trending mode with submitted query |
|---|---|---|
| ![Dashboard](docs/screenshots/01-dashboard.png) | ![Suggestions](docs/screenshots/02-suggestions.png) | ![Trending submitted](docs/screenshots/03-trending-submitted.png) |

---

## License

Released under the [MIT License](LICENSE).
