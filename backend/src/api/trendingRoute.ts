import { Router, Request, Response } from "express";
import { TrendingService } from "../services/trendingService";

export function createTrendingRouter(service: TrendingService): Router {
  const router = Router();

  router.get("/", (_req: Request, res: Response) => {
    res.json(service.top());
  });

  return router;
}
