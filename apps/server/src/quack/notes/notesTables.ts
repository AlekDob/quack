import * as Effect from "effect/Effect";
import * as Predicate from "effect/Predicate";
import type * as SqlClient from "effect/sql/SqlClient";

export const NOTES_SEARCH_TABLE = "quack_notes_search";

/**
 * The vault and its search index. Trigrams match 3+ character substrings ignoring case and
 * accents (as migration 069 does for messages); an SQLite without them scans instead.
 */
export const ensureNotesTables = Effect.fn("QuackTables.notes")(function* (
  sql: SqlClient.SqlClient,
) {
  yield* sql`CREATE TABLE IF NOT EXISTS quack_notes (
    path TEXT PRIMARY KEY,
    body TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  )`;
  const existing = yield* sql`SELECT 1 FROM sqlite_master WHERE name = ${NOTES_SEARCH_TABLE}`;
  if (existing.length > 0) return;
  // ponytail: the index keeps its own copy, keyed by path, since quack_notes' rowids are not
  // stable across VACUUM; the copy doubles the vault's size on disk.
  const created = yield* sql`CREATE VIRTUAL TABLE quack_notes_search USING fts5(
      path, body, tokenize = 'trigram remove_diacritics 1'
    )`.pipe(
    Effect.as(true),
    // Only SQLITE_ERROR means the options are unsupported; other failures retry next start.
    Effect.catchIf(
      (cause) =>
        Predicate.hasProperty(cause.reason.cause, "errcode") && cause.reason.cause.errcode === 1,
      (cause) =>
        Effect.logWarning("Notes search index unavailable; search will scan notes.", cause).pipe(
          Effect.as(false),
        ),
    ),
  );
  if (!created) return;
  yield* sql`CREATE TRIGGER quack_notes_search_insert AFTER INSERT ON quack_notes BEGIN
      INSERT INTO quack_notes_search (path, body) VALUES (new.path, new.body);
    END`;
  yield* sql`CREATE TRIGGER quack_notes_search_update AFTER UPDATE ON quack_notes BEGIN
      DELETE FROM quack_notes_search WHERE path = old.path;
      INSERT INTO quack_notes_search (path, body) VALUES (new.path, new.body);
    END`;
  yield* sql`CREATE TRIGGER quack_notes_search_delete AFTER DELETE ON quack_notes BEGIN
      DELETE FROM quack_notes_search WHERE path = old.path;
    END`;
  yield* sql`INSERT INTO quack_notes_search (path, body) SELECT path, body FROM quack_notes`;
});
