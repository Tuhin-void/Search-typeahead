import { Router, Request, Response } from "express";
import { SystemService } from "../services/systemService";

export function createMetricsRouter(service: SystemService): Router {
  const router = Router();

  router.get("/", (_req: Request, res: Response) => {
    res.json(service.metrics());
  });

  return router;
}
