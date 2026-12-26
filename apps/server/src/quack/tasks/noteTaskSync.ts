// Note → task: what NotesService calls inside each write transaction so tasks stay notes. A task
// note (`tipo: task`) drives its quack_tasks row; any other note links its #task blocks.
import { QuackTaskId } from "@t3tools/contracts/quack/planner";
import { randomUuidV4 } from "@t3tools/provider-core/server/randomUuid";
import * as Effect from "effect/Effect";
import type * as SqlClient from "effect/sql/SqlClient";

import { indexNote, putNoteRow, type StoredNote } from "../notesQueries.ts";
import { linkTaskBlocks } from "./blockTasks.ts";
import {
  needsTaskId,
  originOf,
  safeFileName,
  taskFromNote,
  taskKindOf,
  withOrigin,
  withTaskId,
  type NoteTask,
} from "./taskNoteText.ts";
import { syncOriginBlock, writeTaskNote } from "./taskNoteWriter.ts";
import {
  sameTaskFields,
  selectTask,
  selectTasks,
  setNotePath,
  writeTaskRow,
  type TaskFields,
} from "./taskRows.ts";

/** A note as just written: its row id, path, stored body and write time. */
export interface WrittenNote {
  readonly id: string;
  readonly path: string;
  readonly body: string;
  readonly at: string;
}

/** The row a task note asks for; the queue order and a title the file name had to clean stay. */
function rowFromNote(task: NoteTask, before: TaskFields | undefined): TaskFields {
  const { notePath: _path, ...fields } = task;
  const title =
    before !== undefined && safeFileName(before.title) === task.title ? before.title : task.title;
  const keptDone = before?.status === "Done" ? before.completedAt : null;
  const completedAt =
    task.status === "Done" ? (task.completedAt ?? keptDone ?? task.updatedAt) : null;
  return { ...fields, title, completedAt };
}

/** A task note saved: it gets an id when it has none, then its row follows it. */
const syncTaskNote = Effect.fn("NoteTasks.syncTaskNote")(function* (
  sql: SqlClient.SqlClient,
  note: WrittenNote,
) {
  let body = note.body;
  if (needsTaskId(body)) {
    // Brain's editor keeps its own copy without the id the server added: reuse the path's task.
    const [row] = yield* sql<{ readonly id: string }>`
      SELECT id FROM quack_tasks WHERE note_path = ${note.path}`;
    body = withTaskId(body, row?.id ?? QuackTaskId.make(yield* randomUuidV4));
    yield* sql`UPDATE quack_notes SET body = ${body} WHERE id = ${note.id}`;
    yield* indexNote(sql, { id: note.id, path: note.path, body });
  }
  const task = taskFromNote({ path: note.path, body, updatedAt: note.at });
  if (task === null) return false;
  // A copied task note takes the path: the row that pointed at it lets go.
  yield* sql`UPDATE quack_tasks SET note_path = NULL WHERE note_path = ${note.path}
    AND id <> ${task.id}`;
  const before = yield* selectTask(sql, task.id);
  const after = rowFromNote(task, before);
  if (before === undefined || !sameTaskFields(before, after))
    yield* writeTaskRow(sql, after, before);
  yield* setNotePath(sql, task.id, note.path);
  yield* syncOriginBlock(sql, { path: note.path, body }, after);
  return true;
});

/** The task whose note was at `path` (deleted, or no longer a task note) is archived. */
export const releaseTaskNote = Effect.fn("NoteTasks.release")(function* (
  sql: SqlClient.SqlClient,
  path: string,
  at: string,
) {
  const rows = yield* selectTasks(sql, "note_path = ?", [path]);
  for (const task of rows) {
    yield* setNotePath(sql, task.id, null);
    if (task.archivedAt === null)
      yield* writeTaskRow(sql, { ...task, archivedAt: at, updatedAt: at }, task);
  }
  return rows.length > 0;
});

/** After a note write: true when a task changed, so the planner's lists re-read. */
export const syncNoteTasks = Effect.fn("NoteTasks.sync")(function* (
  sql: SqlClient.SqlClient,
  note: WrittenNote,
  previousBody: string | undefined,
) {
  if (taskKindOf(note.body) !== null) return yield* syncTaskNote(sql, note);
  const released = yield* releaseTaskNote(sql, note.path, note.at);
  const linked = yield* linkTaskBlocks(sql, note, previousBody);
  return released || linked;
});

/** A note moved from `from` to `to`: task notes whose block lives there follow it. */
export const moveTaskOrigins = Effect.fn("NoteTasks.moveOrigins")(function* (
  sql: SqlClient.SqlClient,
  from: string,
  to: string,
  at: string,
) {
  const linked = yield* sql<StoredNote>`SELECT id, path, body, updated_at AS "updatedAt"
    FROM quack_notes WHERE instr(body, 'origine:') > 0`;
  for (const note of linked.filter((each) => originOf(each.body) === from))
    yield* putNoteRow(sql, { path: note.path, body: withOrigin(note.body, to), at });
});

/** One task with a note: whichever side changed last wins; equal fields need no write. */
const reconcileOne = Effect.fn("NoteTasks.reconcileOne")(function* (
  sql: SqlClient.SqlClient,
  row: TaskFields & { readonly notePath?: string | null | undefined },
  note: StoredNote,
  task: NoteTask,
) {
  if (row.notePath !== note.path) yield* setNotePath(sql, row.id, note.path);
  const fromNote = rowFromNote(task, row);
  if (sameTaskFields(row, fromNote)) return;
  if (row.updatedAt > note.updatedAt) yield* writeTaskNote(sql, row, { syncOrigin: true });
  else yield* writeTaskRow(sql, fromNote, row);
});

/** Task notes by task id; two notes with one id (a copied file): the newest wins. */
function taskNotesById(notes: ReadonlyArray<StoredNote>) {
  const byId = new Map<string, { readonly note: StoredNote; readonly task: NoteTask }>();
  for (const note of notes) {
    const task = taskFromNote(note);
    const seen = task === null ? undefined : byId.get(task.id);
    if (task !== null && (seen === undefined || seen.note.updatedAt < note.updatedAt))
      byId.set(task.id, { note, task });
  }
  return byId;
}

/**
 * On start: every active task has its note and every task note its row, without losing either
 * side. Rows written before tasks were notes (or by a build that left notes behind) get or update
 * their note; task notes imported from an older vault get or update their row. Idempotent.
 */
export const reconcileTaskNotes = Effect.fn("NoteTasks.reconcile")(function* (
  sql: SqlClient.SqlClient,
) {
  const notes = yield* sql<StoredNote>`SELECT id, path, body, updated_at AS "updatedAt"
    FROM quack_notes WHERE instr(body, 'tipo:') > 0`;
  for (const note of notes.filter((each) => needsTaskId(each.body)))
    yield* syncTaskNote(sql, { ...note, at: note.updatedAt });
  const byId = taskNotesById(notes);
  for (const row of yield* selectTasks(sql, "1 = 1", [])) {
    const found = byId.get(row.id);
    byId.delete(row.id);
    if (found !== undefined) yield* reconcileOne(sql, row, found.note, found.task);
    else if (row.archivedAt === null) yield* writeTaskNote(sql, row, { syncOrigin: false });
  }
  for (const { note } of byId.values()) yield* syncTaskNote(sql, { ...note, at: note.updatedAt });
});
