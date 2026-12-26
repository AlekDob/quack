// quack_tasks rows written by the task ↔ note sync. The planner keeps its own queries for ranks and
// the calendar; these write a whole task and make its calendar entries follow, as plannerRules says.
import { QuackScheduleEntry, QuackTask, type QuackTaskId } from "@t3tools/contracts/quack/planner";
import { QuackError } from "@t3tools/contracts/quack/rpc";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import type * as SqlClient from "effect/sql/SqlClient";

import { followTaskState, ranksBetween } from "../plannerRules.ts";

export const TASK_COLUMNS = `id, rank, project_id AS "projectId", title, description, status, kind,
  tags, not_before AS "notBefore", due, created_by AS "createdBy",
  source_thread_id AS "sourceThreadId", created_at AS "createdAt", updated_at AS "updatedAt",
  completed_at AS "completedAt", archived_at AS "archivedAt", note_path AS "notePath"`;
const ENTRY_COLUMNS = `id, task_id AS "taskId", date, position, start_time AS "startTime",
  duration_minutes AS "durationMinutes", status, created_at AS "createdAt", updated_at AS "updatedAt"`;

const TaskRow = Schema.Struct({
  ...QuackTask.fields,
  tags: Schema.fromJsonString(QuackTask.fields.tags),
});
export const decodeTasks = Schema.decodeUnknownEffect(Schema.Array(TaskRow));
const decodeEntries = Schema.decodeUnknownEffect(Schema.Array(QuackScheduleEntry));
const encodeTags = Schema.encodeEffect(QuackTask.fields.tags.pipe(Schema.fromJsonString));

/** A task to write: everything but the rank, which a new row gets and an old one keeps. */
export type TaskFields = Omit<QuackTask, "rank" | "notePath">;

export const selectTasks = (
  sql: SqlClient.SqlClient,
  where: string,
  params: ReadonlyArray<string | null>,
) =>
  sql
    .unsafe(`SELECT ${TASK_COLUMNS} FROM quack_tasks WHERE ${where} ORDER BY rank`, params)
    .pipe(Effect.flatMap(decodeTasks));

export const selectTask = (sql: SqlClient.SqlClient, id: string) =>
  Effect.map(selectTasks(sql, "id = ?", [id]), (rows) => rows[0]);

/** New tasks go first; past the top of the rank space they go last instead. */
const newRank = Effect.fn("TaskRows.newRank")(function* (sql: SqlClient.SqlClient) {
  const [edges] = yield* sql<{ readonly first: string | null; readonly last: string | null }>`
    SELECT min(rank) AS first, max(rank) AS last FROM quack_tasks`;
  const rank =
    ranksBetween(null, edges?.first ?? null, 1)?.[0] ??
    ranksBetween(edges?.last ?? null, null, 1)?.[0];
  if (rank === undefined)
    return yield* new QuackError({ message: "The task list is full. Archive some tasks first." });
  return rank;
});

/** Calendar entries follow a status, kind or archive change of a task written here. */
const followEntries = Effect.fn("TaskRows.follow")(function* (
  sql: SqlClient.SqlClient,
  before: TaskFields,
  after: TaskFields,
) {
  const entries = yield* sql
    .unsafe(`SELECT ${ENTRY_COLUMNS} FROM quack_schedule_entries WHERE task_id = ?`, [after.id])
    .pipe(Effect.flatMap(decodeEntries));
  if (entries.length === 0) return;
  const now = yield* DateTime.now;
  const becomesDone = after.status === "Done" && before.status !== "Done";
  const follow = followTaskState({
    entries,
    from: { status: before.status, kind: before.kind, archived: before.archivedAt !== null },
    to: { status: after.status, kind: after.kind, archived: after.archivedAt !== null },
    today: DateTime.formatIsoDate(DateTime.setZone(now, DateTime.zoneMakeLocal())),
    // Entries done with the task carry its completion time, so reopening it finds them.
    at: becomesDone && after.completedAt !== null ? after.completedAt : after.updatedAt,
    doneAt: before.completedAt,
  });
  for (const entry of follow.updated)
    yield* sql`UPDATE quack_schedule_entries SET status = ${entry.status},
      updated_at = ${entry.updatedAt} WHERE id = ${entry.id}`;
  for (const entry of follow.removed)
    yield* sql`DELETE FROM quack_schedule_entries WHERE id = ${entry.id}`;
});

/** Inserts or updates a task row (a new one goes first) and moves its calendar entries along. */
export const writeTaskRow = Effect.fn("TaskRows.write")(function* (
  sql: SqlClient.SqlClient,
  task: TaskFields,
  before: TaskFields | undefined,
) {
  const tags = yield* encodeTags(task.tags);
  if (before === undefined) {
    yield* sql`INSERT INTO quack_tasks (id, rank, project_id, title, description, status, kind,
        tags, not_before, due, created_by, source_thread_id, created_at, updated_at, completed_at,
        archived_at)
      VALUES (${task.id}, ${yield* newRank(sql)}, ${task.projectId}, ${task.title},
        ${task.description}, ${task.status}, ${task.kind}, ${tags}, ${task.notBefore},
        ${task.due}, ${task.createdBy}, ${task.sourceThreadId}, ${task.createdAt},
        ${task.updatedAt}, ${task.completedAt}, ${task.archivedAt})`;
    return;
  }
  yield* sql`UPDATE quack_tasks SET project_id = ${task.projectId}, title = ${task.title},
      description = ${task.description}, status = ${task.status}, kind = ${task.kind},
      tags = ${tags}, not_before = ${task.notBefore}, due = ${task.due},
      created_by = ${task.createdBy}, source_thread_id = ${task.sourceThreadId},
      created_at = ${task.createdAt}, updated_at = ${task.updatedAt},
      completed_at = ${task.completedAt}, archived_at = ${task.archivedAt}
    WHERE id = ${task.id}`;
  yield* followEntries(sql, before, task);
});

export const setNotePath = (sql: SqlClient.SqlClient, id: QuackTaskId, path: string | null) =>
  sql`UPDATE quack_tasks SET note_path = ${path} WHERE id = ${id}`;

/** The planner's fields of two task versions match (the queue order and times aside). */
export const sameTaskFields = (a: TaskFields, b: TaskFields) =>
  a.title === b.title &&
  a.description === b.description &&
  a.status === b.status &&
  a.kind === b.kind &&
  a.projectId === b.projectId &&
  a.notBefore === b.notBefore &&
  a.due === b.due &&
  (a.archivedAt === null) === (b.archivedAt === null) &&
  a.tags.join("\u001f") === b.tags.join("\u001f");
