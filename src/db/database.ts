import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import Database from "better-sqlite3";
import { SCHEMA_SQL } from "./schema.js";

export type Db = Database.Database;

/** Turns a DATABASE_URL into a filesystem path. `:memory:` is passed through. */
export function resolveDbPath(databaseUrl: string): string {
  if (databaseUrl === ":memory:") {
    return ":memory:";
  }
  return databaseUrl.startsWith("file:") ? databaseUrl.slice("file:".length) : databaseUrl;
}

/** Opens (creating if needed) a SQLite database and applies the schema. */
export function createDatabase(databaseUrl: string): Db {
  const path = resolveDbPath(databaseUrl);

  if (path !== ":memory:") {
    mkdirSync(dirname(path), { recursive: true });
  }

  const db = new Database(path);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.exec(SCHEMA_SQL);

  // Idempotently add new columns to session_summaries if migrating an existing DB
  try {
    db.prepare("SELECT duration FROM session_summaries LIMIT 1").get();
  } catch {
    db.exec("ALTER TABLE session_summaries ADD COLUMN duration INTEGER;");
  }
  try {
    db.prepare("SELECT short_summary FROM session_summaries LIMIT 1").get();
  } catch {
    db.exec("ALTER TABLE session_summaries ADD COLUMN short_summary TEXT;");
  }

  return db;
}
