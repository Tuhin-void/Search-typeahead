import Database from "better-sqlite3";
import path from "path";
import fs from "fs";

// Single SQLite connection used by the whole process. better-sqlite3 is
// synchronous and thread-safe by virtue of running everything on the Node
// event loop, so one shared handle is the right shape.

const DB_PATH = path.join(__dirname, "../../data/queries.db");

let connection: Database.Database | null = null;

export function getDb(): Database.Database {
  if (connection) return connection;

  const dataDir = path.dirname(DB_PATH);
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  connection = new Database(DB_PATH);
  // WAL: readers don't block the single writer.
  connection.pragma("journal_mode = WAL");
  // NORMAL: a small durability window in exchange for far fewer fsyncs.
  // Acceptable here because lost counts only affect ranking, not correctness.
  connection.pragma("synchronous = NORMAL");

  connection.exec(`
    CREATE TABLE IF NOT EXISTS queries (
      query TEXT PRIMARY KEY,
      total_count INTEGER NOT NULL,
      recent_count INTEGER NOT NULL DEFAULT 0,
      last_searched_at DATETIME
    );

    CREATE INDEX IF NOT EXISTS idx_queries_query ON queries(query);
  `);

  return connection;
}

export function closeDb(): void {
  if (connection) {
    connection.close();
    connection = null;
  }
}
