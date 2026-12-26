// Block → task: a list block tagged #task in any note is a planner task. Saving the note creates
// the task (and marks the block `^t-<id>`), ticks or renames it, or archives it when #task or the
// block goes away. Runs inside NotesService's write transaction.
import { QuackTaskId } from "@t3tools/contracts/quack/planner";
import { randomUuidV4 } from "@t3tools/provider-core/server/randomUuid";
import { markTaskBlock, plainBlockText, type TaskBlock } from "@t3tools/shared/quackTaskBlocks";
import * as Effect from "effect/Effect";
import type * as SqlClient from "effect/sql/SqlClient";

import { indexNote } from "../notesQueries.ts";
import {
  currentTaskNote,
  sameTitle,
  taskLines,
  writeTaskNote,
  type TaskLine,
} from "./taskNoteWriter.ts";
import { originOf } from "./taskNoteText.ts";
import { selectTask, writeTaskRow, type TaskFields } from "./taskRows.ts";

const MAY_HAVE_TASKS = /#task|\^t-/i;

interface NoteScan {
  readonly path: string;
  readonly at: string;
  /** Marker lines as they were stored, to tell an edit from an unchanged line. */
  readonly before: ReadonlyMap<string, string>;
  /** Stored task blocks missing from the new body: a block that lost its marker takes one. */
  readonly orphans: Array<string>;
}

/**
 * The block's checkbox and text become the task's status and title; the block is its origin. A
 * block cut from one note and pasted in another brings its archived task back.
 */
const updateFromBlock = Effect.fn("BlockTasks.update")(function* (
  sql: SqlClient.SqlClient,
  scan: NoteScan,
  id: string,
  block: TaskBlock,
) {
  const task = yield* selectTask(sql, id);
  if (task === undefined) return false;
  const status = block.done ? "Done" : "To Do";
  const title = block.title === "" || sameTitle(block.title, task.title) ? task.title : block.title;
  const note = yield* currentTaskNote(sql, id);
  const sameOrigin = note !== undefined && originOf(note.body) === scan.path;
  const live = task.archivedAt === null;
  if (task.status === status && task.title === title && sameOrigin && live) return false;
  const completedAt = status === task.status ? task.completedAt : block.done ? scan.at : null;
  const after: TaskFields = {
    ...task,
    status,
    title,
    completedAt,
    archivedAt: null,
    updatedAt: scan.at,
  };
  yield* writeTaskRow(sql, after, task);
  yield* writeTaskNote(sql, after, { origin: scan.path, syncOrigin: false });
  return true;
});

const createFromBlock = Effect.fn("BlockTasks.create")(function* (
  sql: SqlClient.SqlClient,
  scan: NoteScan,
  block: TaskBlock,
) {
  const id = QuackTaskId.make(yield* randomUuidV4);
  const task: TaskFields = {
    id,
    projectId: null,
    title: block.title.slice(0, 300),
    description: "",
    status: block.done ? "Done" : "To Do",
    kind: "task",
    tags: [],
    notBefore: null,
    due: null,
    createdBy: "user",
    sourceThreadId: null,
    createdAt: scan.at,
    updatedAt: scan.at,
    completedAt: block.done ? scan.at : null,
    archivedAt: null,
  };
  yield* writeTaskRow(sql, task, undefined);
  yield* writeTaskNote(sql, task, { origin: scan.path, syncOrigin: false });
  return id;
});

/**
 * Archives a task whose block stopped being one (archived, not deleted: it can come back from the
 * planner). `origin` guards a block that moved to another note before this one was saved.
 */
const archiveBlockTask = Effect.fn("BlockTasks.archive")(function* (
  sql: SqlClient.SqlClient,
  id: string,
  at: string,
  origin?: string,
) {
  const task = yield* selectTask(sql, id);
  if (task === undefined || task.archivedAt !== null) return false;
  const note = yield* currentTaskNote(sql, id);
  if (origin !== undefined && (note === undefined || originOf(note.body) !== origin)) return false;
  const after: TaskFields = { ...task, archivedAt: at, updatedAt: at };
  yield* writeTaskRow(sql, after, task);
  yield* writeTaskNote(sql, after, { origin: null, syncOrigin: false });
  return true;
});

/** One task line after the block side wins: its new text, and whether a task changed. */
const syncLine = Effect.fn("BlockTasks.syncLine")(function* (
  sql: SqlClient.SqlClient,
  scan: NoteScan,
  line: TaskLine,
) {
  const { task, text } = line;
  if (task.id !== null && !task.tagged)
    return { text: plainBlockText(text), changed: yield* archiveBlockTask(sql, task.id, scan.at) };
  if (task.id !== null) {
    if (scan.before.get(task.id) === text) return { text, changed: false };
    return { text, changed: yield* updateFromBlock(sql, scan, task.id, task) };
  }
  if (task.title === "") return { text, changed: false };
  const reused = scan.orphans.shift();
  if (reused !== undefined) yield* updateFromBlock(sql, scan, reused, task);
  const id = reused ?? (yield* createFromBlock(sql, scan, task));
  return { text: markTaskBlock(text, id), changed: true };
});

const markedLines = (body: string | undefined) =>
  new Map(
    taskLines(body ?? "").flatMap((line) =>
      line.task.id === null ? [] : [[line.task.id, line.text] as const],
    ),
  );

/**
 * Links the #task blocks of a saved note (not a task note) with their tasks. Returns the body to
 * store (blocks marked or unlinked) and whether a task changed.
 */
export const linkTaskBlocks = Effect.fn("BlockTasks.link")(function* (
  sql: SqlClient.SqlClient,
  note: { readonly id: string; readonly path: string; readonly body: string; readonly at: string },
  previousBody: string | undefined,
) {
  const before = markedLines(previousBody);
  if (!MAY_HAVE_TASKS.test(note.body) && before.size === 0) return false;
  const found = taskLines(note.body);
  const present = new Set(found.map((line) => line.task.id));
  const orphans = [...before.keys()].filter((id) => !present.has(id));
  const scan: NoteScan = { path: note.path, at: note.at, before, orphans };
  const lines = note.body.split("\n");
  let changed = false;
  for (const line of found) {
    const result = yield* syncLine(sql, scan, line);
    lines[line.index] = line.head + result.text;
    changed = result.changed || changed;
  }
  for (const id of scan.orphans)
    changed = (yield* archiveBlockTask(sql, id, note.at, note.path)) || changed;
  const body = lines.join("\n");
  if (body === note.body) return changed;
  yield* sql`UPDATE quack_notes SET body = ${body} WHERE id = ${note.id}`;
  yield* indexNote(sql, { id: note.id, path: note.path, body });
  return true;
});
