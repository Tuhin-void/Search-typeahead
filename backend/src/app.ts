import express from "express";

import { PORT } from "./config/constants";
import { closeDb } from "./storage/database";
import { bootstrap } from "./storage/seed";
import { BatchBuffer } from "./storage/batchBuffer";
import { DecayJob } from "./storage/decayJob";
import { QueryIndex } from "./models/queryIndex";
import { ShardedCache } from "./cache/shardedCache";
import { LatencyTracker } from "./utils/latencyTracker";
import { SuggestService } from "./services/suggestService";
import { SearchService } from "./services/searchService";
import { TrendingService } from "./services/trendingService";
import { SystemService } from "./services/systemService";
import { createSuggestRouter } from "./api/suggestRoute";
import { createSearchRouter } from "./api/searchRoute";
import { createTrendingRouter } from "./api/trendingRoute";
import { createCacheDebugRouter } from "./api/cacheDebugRoute";
import { createMetricsRouter } from "./api/metricsRoute";

// Composition root. Every module is wired here so each one stays focused on
// its single responsibility and is straightforward to test in isolation.

function main(): void {
  const index = new QueryIndex();
  bootstrap(index);

  const cache = new ShardedCache();
  const trendingService = new TrendingService(index);
  const buffer = new BatchBuffer(index, cache, trendingService);
  const decay = new DecayJob(index, cache, trendingService);

  const suggestLatency = new LatencyTracker();
  const suggestService = new SuggestService(index, cache);
  const searchService = new SearchService(buffer);
  const systemService = new SystemService(index, cache, buffer, suggestLatency);

  const app = express();
  app.use(express.json());

  app.get("/", (_req, res) => {
    res.json({
      status: "running",
      endpoints: ["/suggest", "/search", "/trending", "/cache/debug", "/metrics"],
    });
  });
  app.use("/suggest", createSuggestRouter(suggestService, suggestLatency));
  app.use("/search", createSearchRouter(searchService));
  app.use("/trending", createTrendingRouter(trendingService));
  app.use("/cache/debug", createCacheDebugRouter(cache));
  app.use("/metrics", createMetricsRouter(systemService));

  buffer.start();
  decay.start();

  const server = app.listen(PORT, () => {
    console.log(`Typeahead server listening on http://localhost:${PORT}`);
  });

  const shutdown = () => {
    console.log("\nShutting down...");
    buffer.stop();
    decay.stop();
    server.close();
    closeDb();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main();
