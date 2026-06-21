import { Router, Request, Response } from "express";
import { SearchService } from "../services/searchService";

export function createSearchRouter(service: SearchService): Router {
  const router = Router();

  router.post("/", (req: Request, res: Response) => {
    const query = typeof req.body?.query === "string" ? req.body.query : "";
    const result = service.record(query);
    if (!result.accepted) {
      res.status(400).json({ error: result.reason ?? "invalid request" });
      return;
    }
    res.json({ message: "Searched" });
  });

  return router;
}
