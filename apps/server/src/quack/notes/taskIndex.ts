// quack_tasks is an index of the task notes: NotesService updates it in the same transaction as
// every note write, so the list and its ranks stay fast. The queue order (`rank`) lives only here.
import { QuackError, QuackScheduleEntry, QuackTask } from "@t3tools/contracts";
import { randomUuidV4 } from "@t3tools/provider-core/server/randomUuid";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import type * as SqlClient from "effect/sql/SqlClient";

import { followTaskState, ranksBetween } from "../plannerRules.ts";
import { titleFromPath } from "./noteText.ts";
import type { StoredNote } from "./paperoNotes.ts";
import {
  needsTaskId,
  taskFromNote,
  taskNoteBody,
  taskNotePath,
  withTaskId,
  type NoteTask,
} from "./taskNotes.ts";

export const TASK_COLUMNS = `id, rank, project_id AS "projectId", title, description, status, kind,
  tags, not_before AS "notBefore", due, created_by AS "createdBy",
  source_thread_id AS "sourceThreadId", created_at AS "createdAt", updated_at AS "updatedAt",
  completed_at AS "completedAt", archived_at AS "archivedAt", note_path AS "notePath"`;
const TaskRow = Schema.Struct({
  ...QuackTask.fields,
  tags: Schema.fromJsonString(QuackTask.fields.tags),
});
export const decodeTasks = Schema.decodeUnknownEffect(Schema.Array(TaskRow));
const decodeEntries = Schema.decodeUnknownEffect(Schema.Array(QuackScheduleEntry));
const encodeTags = Schema.encodeEffect(QuackTask.fields.tags.pipe(Schema.fromJsonString));
const encodePaths = Schema.encodeEffect(Schema.fromJsonString(Schema.Array(Schema.String)));

/** Index rows matching a condition, and their schedule entries, are gone. True when any was. */
const dropTasks = Effect.fn("TaskIndex.drop")(function* (
  sql: SqlClient.SqlClient,
  where: string,
  params: ReadonlyArray<string>,
) {
  const ids = yield* sql.unsafe<{ readonly id: string }>(
    `SELECT id FROM quack_tasks WHERE ${where}`,
    params,
  );
  if (ids.length === 0) return false;
  yield* sql.unsafe(
    `DELETE FROM quack_schedule_entries WHERE task_id IN (SELECT id FROM quack_tasks WHERE ${where})`,
    params,
  );
  yield* sql.unsafe(`DELETE FROM quack_tasks WHERE ${where}`, params);
  return true;
});

/** New tasks go first; past the bottom of the rank space they go last instead. */
const newRank = Effect.fn("TaskIndex.newRank")(function* (sql: SqlClient.SqlClient) {
  const [edges] = yield* sql<{ readonly first: string | null; readonly last: string | null }>`
    SELECT min(rank) AS first, max(rank) AS last FROM quack_tasks`;
  const rank =
    ranksBetween(null, edges?.first ?? null, 1)?.[0] ??
    ranksBetween(edges?.last ?? null, null, 1)?.[0];
  if (rank === undefined)
    return yield* new QuackError({ message: "The task list is full. Archive some tasks first." });
  return rank;
});

/** Calendar entries follow a status, kind or archive change, as plannerRules says. */
const followEntries = Effect.fn("TaskIndex.follow")(function* (
  sql: SqlClient.SqlClient,
  before: Pick<QuackTask, "status" | "kind" | "archivedAt" | "completedAt">,
  after: NoteTask,
) {
  const entries = yield* sql`SELECT id, task_id AS "taskId", date, position,
      start_time AS "startTime", duration_minutes AS "durationMinutes", status,
      created_at AS "createdAt", updated_at AS "updatedAt"
    FROM quack_schedule_entries WHERE task_id = ${after.id}`.pipe(Effect.flatMap(decodeEntries));
  if (entries.length === 0) return;
  const now = yield* DateTime.now;
  const becomesDone = before.status !== "Done" && after.status === "Done";
  const follow = followTaskState({
    entries,
    from: { status: before.status, kind: before.kind, archived: before.archivedAt !== null },
    to: { status: after.status, kind: after.kind, archived: after.archivedAt !== null },
    today: DateTime.formatIsoDate(DateTime.setZone(now, DateTime.zoneMakeLocal())),
    // Entries done with the task carry its completion time, so reopening it finds them.
    at: becomesDone ? (after.completedAt ?? DateTime.formatIso(now)) : DateTime.formatIso(now),
    doneAt: before.completedAt,
  });
  for (const entry of follow.updated)
    yield* sql`UPDATE quack_schedule_entries SET status = ${entry.status},
      updated_at = ${entry.updatedAt} WHERE id = ${entry.id}`;
  for (const entry of follow.removed)
    yield* sql`DELETE FROM quack_schedule_entries WHERE id = ${entry.id}`;
});

/** Upserts the index row of a task note, keeping its rank. */
const indexTask = Effect.fn("TaskIndex.indexTask")(function* (
  sql: SqlClient.SqlClient,
  task: NoteTask,
) {
  const [before] = yield* sql<{
    readonly rank: string;
    readonly status: QuackTask["status"];
    readonly kind: QuackTask["kind"];
    readonly completedAt: string | null;
    readonly archivedAt: string | null;
  }>`SELECT rank, status, kind, completed_at AS "completedAt", archived_at AS "archivedAt"
    FROM quack_tasks WHERE id = ${task.id}`;
  const keptDone = before?.status === "Done" ? before.completedAt : null;
  const completedAt =
    task.status === "Done" ? (task.completedAt ?? keptDone ?? task.updatedAt) : null;
  const row = { ...task, completedAt };
  yield* sql`INSERT INTO quack_tasks (id, rank, project_id, title, description, status, kind,
      tags, not_before, due, created_by, source_thread_id, created_at, updated_at, completed_at,
      archived_at, note_path)
    VALUES (${row.id}, ${before?.rank ?? (yield* newRank(sql))}, ${row.projectId}, ${row.title},
      ${row.description}, ${row.status}, ${row.kind}, ${yield* encodeTags(row.tags)},
      ${row.notBefore}, ${row.due}, ${row.createdBy}, ${row.sourceThreadId}, ${row.createdAt},
      ${row.updatedAt}, ${row.completedAt}, ${row.archivedAt}, ${row.notePath})
    ON CONFLICT (id) DO UPDATE SET project_id = excluded.project_id, title = excluded.title,
      description = excluded.description, status = excluded.status, kind = excluded.kind,
      tags = excluded.tags, not_before = excluded.not_before, due = excluded.due,
      created_by = excluded.created_by, source_thread_id = excluded.source_thread_id,
      created_at = excluded.created_at, updated_at = excluded.updated_at,
      completed_at = excluded.completed_at, archived_at = excluded.archived_at,
      note_path = excluded.note_path`;
  if (before !== undefined) yield* followEntries(sql, before, row);
});

/**
 * A task note saved without its id gets one: the id its path already has in the index (the Notes
 * page editor keeps its own copy of the body, without the id the server added), else a new one.
 */
export const withTaskIds = Effect.fn("TaskIndex.withTaskIds")(function* (
  sql: SqlClient.SqlClient,
  put: ReadonlyArray<StoredNote>,
) {
  return yield* Effect.forEach(put, (note) =>
    Effect.gen(function* () {
      if (!needsTaskId(note.body)) return note;
      const [row] = yield* sql<{ readonly id: string }>`
        SELECT id FROM quack_tasks WHERE note_path = ${note.path}`;
      return { ...note, body: withTaskId(note.body, row?.id ?? (yield* randomUuidV4)) };
    }),
  );
});

/**
 * Brings the index in line with one committed batch (puts first, so a moved note keeps its row).
 * True when a task changed, so the planner refreshes.
 */
export const syncTaskIndex = Effect.fn("TaskIndex.sync")(function* (
  sql: SqlClient.SqlClient,
  put: ReadonlyArray<StoredNote>,
  removed: ReadonlyArray<string>,
) {
  let changed = false;
  for (const note of put) {
    const task = taskFromNote(note);
    // ponytail: two notes with the same task_id (a copied file) share one row, the last write wins.
    const dropped = yield* dropTasks(sql, "note_path = ? AND id <> ?", [note.path, task?.id ?? ""]);
    if (task !== null) yield* indexTask(sql, task);
    changed = changed || dropped || task !== null;
  }
  if (removed.length === 0) return changed;
  const paths = yield* encodePaths(removed);
  const dropped = yield* dropTasks(sql, "note_path IN (SELECT value FROM json_each(?))", [paths]);
  return changed || dropped;
});

/**
 * Tasks saved before tasks were notes get their note, once: same id, same rank. A row without
 * `note_path` is one not migrated yet, so a second run does nothing.
 */
export const migrateTasksToNotes = Effect.fn("TaskIndex.migrate")(function* (
  sql: SqlClient.SqlClient,
) {
  const tasks = yield* sql
    .unsafe(`SELECT ${TASK_COLUMNS} FROM quack_tasks WHERE note_path IS NULL ORDER BY rank`)
    .pipe(Effect.flatMap(decodeTasks));
  if (tasks.length === 0) return;
  yield* sql.withTransaction(
    Effect.gen(function* () {
      const paths = yield* sql<{ readonly path: string }>`SELECT path FROM quack_notes`;
      const taken = new Set(paths.map((row) => row.path.toLowerCase()));
      for (const task of tasks) {
        const path = taskNotePath(task.kind, task.title, taken);
        taken.add(path.toLowerCase());
        const readers = task.createdBy === "user" ? undefined : task.createdBy;
        yield* sql`INSERT INTO quack_notes (path, body, updated_at)
          VALUES (${path}, ${taskNoteBody(task, undefined, readers)},
            ${Date.parse(task.updatedAt) || 0})`;
        yield* sql`UPDATE quack_tasks SET note_path = ${path}, title = ${titleFromPath(path)}
          WHERE id = ${task.id}`;
      }
    }),
  );
});
