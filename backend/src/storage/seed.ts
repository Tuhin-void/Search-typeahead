import fs from "fs";
import path from "path";
import { getDb } from "./database";
import { QueryIndex } from "../models/queryIndex";

// Boot sequence in two phases:
//
//   1. If the SQLite table is empty, parse the CSV once and bulk-insert.
//      This is the only time the CSV is touched at runtime.
//
//   2. Stream every row from SQLite into the in-memory QueryIndex
//      (Map + Trie). After this, the application reads from memory and
//      uses SQLite only as a durable write-through target.

const CSV_PATH = path.join(__dirname, "../../../dataset/queries.csv");

interface QueryRow {
  query: string;
  total_count: number;
  recent_count: number;
}

export function bootstrap(index: QueryIndex): { rowCount: number; seeded: boolean } {
  const seeded = seedFromCsvIfEmpty();
  const rowCount = hydrateIndex(index);
  return { rowCount, seeded };
}

function seedFromCsvIfEmpty(): boolean {
  const db = getDb();
  const { count } = db.prepare("SELECT COUNT(*) AS count FROM queries").get() as {
    count: number;
  };
  if (count > 0) {
    console.log(`[seed] SQLite already populated (${count} rows). Skipping CSV import.`);
    return false;
  }

  if (!fs.existsSync(CSV_PATH)) {
    throw new Error(
      `Dataset missing at ${CSV_PATH}. Run dataset/preprocess_orcas.py first.`,
    );
  }

  console.log("[seed] Importing dataset/queries.csv into SQLite...");

  const insert = db.prepare(
    "INSERT INTO queries (query, total_count, recent_count, last_searched_at) VALUES (?, ?, 0, NULL)",
  );

  const lines = fs.readFileSync(CSV_PATH, "utf-8").split("\n");
  const tx = db.transaction(() => {
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      const lastComma = line.lastIndexOf(",");
      if (lastComma === -1) continue;

      const query = line.slice(0, lastComma).trim().toLowerCase();
      const total = parseInt(line.slice(lastComma + 1).trim(), 10);
      if (!query || Number.isNaN(total) || total < 0) continue;

      insert.run(query, total);
    }
  });

  const start = Date.now();
  tx();
  const elapsed = Date.now() - start;
  console.log(`[seed] Imported CSV in ${elapsed}ms`);
  return true;
}

function hydrateIndex(index: QueryIndex): number {
  const db = getDb();
  const rows = db
    .prepare("SELECT query, total_count, recent_count FROM queries")
    .all() as QueryRow[];

  const start = Date.now();
  for (const row of rows) {
    index.load(row.query, row.total_count, row.recent_count);
  }
  const elapsed = Date.now() - start;
  console.log(
    `[seed] Loaded ${rows.length} rows from SQLite into in-memory index in ${elapsed}ms`,
  );
  return rows.length;
}
