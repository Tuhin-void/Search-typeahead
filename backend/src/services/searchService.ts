import { BatchBuffer } from "../storage/batchBuffer";

// Write path for POST /search. The endpoint hands off the query and returns
// immediately. The buffer aggregates and flushes asynchronously.

export class SearchService {
  private readonly buffer: BatchBuffer;

  constructor(buffer: BatchBuffer) {
    this.buffer = buffer;
  }

  record(rawQuery: string): { accepted: boolean; reason?: string } {
    const query = rawQuery.trim().toLowerCase();
    if (!query) return { accepted: false, reason: "query is required" };
    this.buffer.add(query);
    return { accepted: true };
  }
}
