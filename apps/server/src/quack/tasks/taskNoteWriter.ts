// Task → note: after a task row changes, its note in Task/ (or Routine/) is written to match, and
// the #task block it came from follows its checkbox and title. Runs inside the caller's transaction.
import { noteTitleFromPath } from "@t3tools/contracts/quack/notes";
import { PaperoId } from "@t3tools/contracts/quack/paperi";
import { parseTaskBlock, taskBlockText, type TaskBlock } from "@t3tools/shared/quackTaskBlocks";
import * as Effect from "effect/Effect";
import type * as SqlClient from "effect/sql/SqlClient";

import {
  appendBlock,
  indexNote,
  putNoteRow,
  selectStoredNote,
  todayDailyPath,
  type StoredNote,
} from "../notesQueries.ts";
import {
  originOf,
  renamedTaskPath,
  safeFileName,
  taskFromNote,
  taskNoteBody,
  taskNotePath,
  withOrigin,
} from "./taskNoteText.ts";
import { setNotePath, type TaskFields } from "./taskRows.ts";

const ITEM_LINE = /^(\s*(?:[-*+]|\d+[.)])\s)(.*)$/;
const CODE_FENCE = /^\s*(```|~~~)/;

export interface TaskLine {
  readonly index: number;
  /** Indent and list marker, kept as written. */
  readonly head: string;
  readonly text: string;
  readonly task: TaskBlock;
}

/** The list items of a body that are (or were) tasks, outside frontmatter and code. */
export function taskLines(body: string): Array<TaskLine> {
  const lines = body.split("\n");
  const start = lines[0]?.trim() === "---" ? lines.indexOf("---", 1) + 1 : 0;
  const found: Array<TaskLine> = [];
  let inFence = false;
  lines.forEach((line, index) => {
    if (index < start) return;
    if (CODE_FENCE.test(line)) inFence = !inFence;
    const match = inFence ? null : ITEM_LINE.exec(line);
    const task = match ? parseTaskBlock(match[2]!) : null;
    if (match && task) found.push({ index, head: match[1]!, text: match[2]!, task });
  });
  return found;
}

/** Lower-case paths of every note, so a new task note never takes another's place. */
const takenPaths = (sql: SqlClient.SqlClient) =>
  Effect.map(
    sql<{ readonly path: string }>`SELECT path FROM quack_notes`,
    (rows) => new Set(rows.map((row) => row.path.toLowerCase())),
  );

/** Where a task's note goes; reading every path only when it has to move or be created. */
const taskPathFor = Effect.fn("TaskNotes.pathFor")(function* (
  sql: SqlClient.SqlClient,
  current: string | undefined,
  task: TaskFields,
) {
  if (current !== undefined && renamedTaskPath(current, task, new Set()) === current)
    return current;
  const taken = yield* takenPaths(sql);
  return current === undefined
    ? taskNotePath(task.kind, task.title, taken)
    : renamedTaskPath(current, task, taken);
});

/** The note a task row points at, when it still holds that task. */
export const currentTaskNote = Effect.fn("TaskNotes.current")(function* (
  sql: SqlClient.SqlClient,
  id: string,
) {
  const [row] = yield* sql<{ readonly path: string | null }>`
    SELECT note_path AS path FROM quack_tasks WHERE id = ${id}`;
  if (row?.path == null) return undefined;
  const note = yield* selectStoredNote(sql, row.path);
  return note !== undefined && taskFromNote(note)?.id === id ? note : undefined;
});

/** A Papero's task is read by that Papero (and the user); anyone else's by every agent. */
const readersOf = (createdBy: string) =>
  createdBy === "user" || createdBy === "agent" ? [] : [PaperoId.make(createdBy)];

export interface WriteTaskNoteOptions {
  /** Sets (`null`: clears) the `origine` block link; undefined keeps it. */
  readonly origin?: string | null;
  /** The origin block follows the task; off when the block itself is the change. */
  readonly syncOrigin: boolean;
}

/** Writes a task's note (renamed when its title or kind moved it) and points the row at it. */
export const writeTaskNote = Effect.fn("TaskNotes.write")(function* (
  sql: SqlClient.SqlClient,
  task: TaskFields,
  options: WriteTaskNoteOptions,
) {
  const current = yield* currentTaskNote(sql, task.id);
  const path = yield* taskPathFor(sql, current?.path, task);
  const fields = taskNoteBody(task, current?.body);
  const body = options.origin === undefined ? fields : withOrigin(fields, options.origin);
  if (current !== undefined && path !== current.path)
    yield* sql`UPDATE quack_notes SET path = ${path}, title = ${noteTitleFromPath(path)}
      WHERE id = ${current.id}`;
  const note = { path, body, at: task.updatedAt };
  yield* putNoteRow(sql, note, readersOf(task.createdBy));
  yield* setNotePath(sql, task.id, path);
  if (options.syncOrigin) yield* syncOriginBlock(sql, { path, body }, task);
  return path;
});

/** Task → block: the origin block follows the task's checkbox and title; a lost block unlinks. */
export const syncOriginBlock = Effect.fn("TaskNotes.syncOrigin")(function* (
  sql: SqlClient.SqlClient,
  taskNote: { readonly path: string; readonly body: string },
  task: TaskFields,
) {
  const origin = originOf(taskNote.body);
  if (origin === null) return;
  const source = yield* selectStoredNote(sql, origin);
  const line = source && taskLines(source.body).find((each) => each.task.id === task.id);
  if (source === undefined || line === undefined) {
    const body = withOrigin(taskNote.body, null);
    return yield* putNoteRow(sql, { path: taskNote.path, body, at: task.updatedAt });
  }
  const done = task.status === "Done";
  if (line.task.done === done && sameTitle(line.task.title, task.title)) return;
  const text = taskBlockText({ done, title: task.title, tags: line.task.tags, id: task.id });
  yield* replaceLine(sql, source, line, text, task.updatedAt);
});

/** A block title and a task title that came from it (file-safe on the note side) match. */
export const sameTitle = (block: string, task: string) =>
  block === task || safeFileName(block) === task;

const replaceLine = Effect.fn("TaskNotes.replaceLine")(function* (
  sql: SqlClient.SqlClient,
  note: StoredNote,
  line: TaskLine,
  text: string,
  at: string,
) {
  const lines = note.body.split("\n");
  lines[line.index] = line.head + text;
  const body = lines.join("\n");
  yield* sql`UPDATE quack_notes SET body = ${body}, updated_at = ${at} WHERE id = ${note.id}`;
  yield* indexNote(sql, { id: note.id, path: note.path, body });
});

/** A new task as a #task block at the end of today's journal; its note points back at it. */
export const addTaskToDaily = Effect.fn("TaskNotes.addToDaily")(function* (
  sql: SqlClient.SqlClient,
  task: TaskFields,
) {
  const path = yield* todayDailyPath;
  const daily = yield* selectStoredNote(sql, path);
  const block = `- ${taskBlockText({ done: false, title: task.title, tags: ["#task"], id: task.id })}`;
  const body = appendBlock(daily?.body ?? `# ${noteTitleFromPath(path)}\n`, block);
  yield* putNoteRow(sql, { path, body, at: task.updatedAt });
  return path;
});
