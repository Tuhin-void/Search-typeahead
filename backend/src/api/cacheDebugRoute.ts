import { Router, Request, Response } from "express";
import { ShardedCache } from "../cache/shardedCache";

export function createCacheDebugRouter(cache: ShardedCache): Router {
  const router = Router();

  router.get("/", (req: Request, res: Response) => {
    const prefix = (req.query.prefix as string) ?? "";
    if (!prefix.trim()) {
      res.status(400).json({ error: "prefix query parameter is required" });
      return;
    }
    res.json(cache.routingDebug(prefix.trim()));
  });

  return router;
}
