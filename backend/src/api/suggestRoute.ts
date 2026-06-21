import { Router, Request, Response } from "express";
import { SuggestService } from "../services/suggestService";
import { parseRankMode } from "../ranking/ranker";
import { LatencyTracker } from "../utils/latencyTracker";

export function createSuggestRouter(
  service: SuggestService,
  latency: LatencyTracker,
): Router {
  const router = Router();

  router.get("/", (req: Request, res: Response) => {
    const started = Date.now();
    const prefix = (req.query.q as string) ?? "";
    const mode = parseRankMode(req.query.rank as string);
    const suggestions = service.suggest(prefix, mode);
    latency.observe(Date.now() - started);
    res.json(suggestions);
  });

  return router;
}
