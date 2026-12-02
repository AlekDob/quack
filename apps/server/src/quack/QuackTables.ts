import * as Effect from "effect/Effect";
import * as SqlClient from "effect/sql/SqlClient";

/**
 * Quack's tables, created on first use instead of by a numbered migration: the migrator refuses
 * to start once a recorded id is above one upstream adds later, so a fork cannot own an id.
 * A new column later needs its own guarded `ALTER TABLE` here.
 */
export const ensureQuackTables = Effect.fn("QuackTables.ensure")(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`CREATE TABLE IF NOT EXISTS quack_paperi (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    instructions TEXT NOT NULL,
    duck TEXT,
    project_id TEXT NOT NULL,
    thread_id TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`;
  yield* sql`CREATE TABLE IF NOT EXISTS quack_papero_memories (
    papero_id TEXT NOT NULL,
    id TEXT NOT NULL,
    text TEXT NOT NULL,
    owner TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (papero_id, id)
  )`;
  // What the native conversation of a Papero's chat already holds, so unchanged context is not resent.
  yield* sql`CREATE TABLE IF NOT EXISTS quack_papero_context (
    thread_id TEXT PRIMARY KEY,
    native_thread_id TEXT,
    context_hash TEXT NOT NULL,
    turns_since INTEGER NOT NULL
  )`;
  yield* sql`CREATE TABLE IF NOT EXISTS quack_tasks (
    id TEXT PRIMARY KEY,
    rank TEXT NOT NULL,
    project_id TEXT,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    status TEXT NOT NULL,
    kind TEXT NOT NULL,
    tags TEXT NOT NULL,
    not_before TEXT,
    due TEXT,
    created_by TEXT NOT NULL,
    source_thread_id TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    completed_at TEXT,
    archived_at TEXT
  )`;
  // Tasks are notes (tasks/noteTaskSync.ts): the row points at its note. An older build may
  // have added the column already.
  const taskColumns = yield* sql<{
    readonly name: string;
  }>`SELECT name FROM pragma_table_info('quack_tasks')`;
  if (!taskColumns.some((column) => column.name === "note_path"))
    yield* sql`ALTER TABLE quack_tasks ADD COLUMN note_path TEXT`;
  yield* sql`CREATE INDEX IF NOT EXISTS quack_tasks_note_idx ON quack_tasks(note_path)`;
  yield* sql`CREATE INDEX IF NOT EXISTS quack_tasks_rank_idx ON quack_tasks(archived_at, rank)`;
  yield* sql`CREATE TABLE IF NOT EXISTS quack_schedule_entries (
    id TEXT PRIMARY KEY,
    task_id TEXT NOT NULL,
    date TEXT NOT NULL,
    position TEXT NOT NULL,
    start_time TEXT,
    duration_minutes INTEGER,
    status TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`;
  yield* sql`CREATE INDEX IF NOT EXISTS quack_schedule_date_idx ON quack_schedule_entries(date, position)`;
  yield* sql`CREATE INDEX IF NOT EXISTS quack_schedule_task_idx ON quack_schedule_entries(task_id)`;
  yield* ensureNoteTables();
});

// Notes: the body is the truth; links, tags and the search index are rebuilt from it on each write.
/**
 * Builds before the Notes vault kept a path/body `quack_notes` (with its own search table and
 * triggers). Its rows are kept under another name so the vault's table can take the name.
 */
const setAsideLegacyNotes = Effect.fn("QuackTables.setAsideLegacyNotes")(function* () {
  const sql = yield* SqlClient.SqlClient;
  const columns = yield* sql<{
    readonly name: string;
  }>`SELECT name FROM pragma_table_info('quack_notes')`;
  if (columns.length === 0 || columns.some((column) => column.name === "title")) return;
  yield* sql`DROP TRIGGER IF EXISTS quack_notes_search_insert`;
  yield* sql`DROP TRIGGER IF EXISTS quack_notes_search_update`;
  yield* sql`DROP TRIGGER IF EXISTS quack_notes_search_delete`;
  yield* sql`DROP TABLE IF EXISTS quack_notes_search`;
  yield* sql`ALTER TABLE quack_notes RENAME TO quack_notes_legacy`;
});

const ensureNoteTables = Effect.fn("QuackTables.ensureNotes")(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* setAsideLegacyNotes();
  yield* sql`CREATE TABLE IF NOT EXISTS quack_notes (
    id TEXT PRIMARY KEY,
    path TEXT NOT NULL UNIQUE COLLATE NOCASE,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    visibility TEXT NOT NULL,
    author TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`;
  yield* sql`CREATE INDEX IF NOT EXISTS quack_notes_title_idx ON quack_notes(title COLLATE NOCASE)`;
  yield* sql`CREATE TABLE IF NOT EXISTS quack_note_agents (
    note_id TEXT NOT NULL,
    papero_id TEXT NOT NULL,
    PRIMARY KEY (note_id, papero_id)
  )`;
  yield* sql`CREATE TABLE IF NOT EXISTS quack_note_links (
    note_id TEXT NOT NULL,
    target TEXT NOT NULL,
    PRIMARY KEY (note_id, target)
  )`;
  yield* sql`CREATE INDEX IF NOT EXISTS quack_note_links_target_idx ON quack_note_links(target)`;
  yield* sql`CREATE TABLE IF NOT EXISTS quack_note_tags (
    note_id TEXT NOT NULL,
    tag TEXT NOT NULL,
    PRIMARY KEY (note_id, tag)
  )`;
  yield* sql`CREATE INDEX IF NOT EXISTS quack_note_tags_tag_idx ON quack_note_tags(tag)`;
  // node:sqlite ships FTS5; remove_diacritics makes "perche" find "perché", as Alek Notes does.
  yield* sql`CREATE VIRTUAL TABLE IF NOT EXISTS quack_notes_fts USING fts5(
    note_id UNINDEXED, title, body, tokenize = 'unicode61 remove_diacritics 2'
  )`;
});
