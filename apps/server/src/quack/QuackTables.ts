import * as Effect from "effect/Effect";
import * as SqlClient from "effect/sql/SqlClient";

import { ensureNotesTables } from "./notes/notesTables.ts";
import { migratePaperoMemories } from "./notes/paperoNotes.ts";
import { migrateTasksToNotes } from "./notes/taskIndex.ts";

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
  // Memory moved to notes (paperoNotes.ts); the table stays for the one-time copy of old rows.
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
  // Tasks are notes now (notes/taskIndex.ts): the row is their index and points at the note.
  const taskColumns = yield* sql<{ readonly name: string }>`PRAGMA table_info(quack_tasks)`;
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
  yield* ensureNotesTables(sql);
  yield* migratePaperoMemories(sql);
  yield* migrateTasksToNotes(sql);
});
