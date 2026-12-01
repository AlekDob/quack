// A list block tagged #task in any note is a task, both ways. Runs inside NotesService's commit
// transaction: block edits become task note writes, task changes rewrite their origin block.
import { QuackTaskId } from "@t3tools/contracts";
import { randomUuidV4 } from "@t3tools/provider-core/server/randomUuid";
import {
  markTaskBlock,
  parseTaskBlock,
  plainBlockText,
  taskBlockText,
  type TaskBlock,
} from "@t3tools/shared/quackNotes";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import type * as SqlClient from "effect/sql/SqlClient";

import { parseFrontmatter, safeFileName } from "./noteText.ts";
import type { StoredNote } from "./paperoNotes.ts";
import {
  renamedTaskPath,
  taskFromNote,
  taskNoteBody,
  taskNotePath,
  withOrigin,
  type NoteTask,
  type TaskNoteFields,
} from "./taskNotes.ts";

const ITEM_LINE = /^(\s*(?:[-*+]|\d+[.)])\s)(.*)$/;
const CODE_FENCE = /^\s*(```|~~~)/;
const MAY_HAVE_TASKS = /#task|\^t-/i;

interface TaskLine {
  readonly index: number;
  /** Indent and list marker, kept as written. */
  readonly head: string;
  readonly text: string;
  readonly task: TaskBlock;
}

/** The list items of a body that are (or were) tasks, outside frontmatter and code. */
function taskLines(body: string): Array<TaskLine> {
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

/** One commit's notes while blocks and tasks are linked: puts by path, then removals. */
interface Batch {
  readonly sql: SqlClient.SqlClient;
  readonly notes: Map<string, StoredNote>;
  readonly removed: Set<string>;
  readonly now: number;
  taken: Set<string> | null;
}

const selectStored = (sql: SqlClient.SqlClient, path: string) =>
  Effect.map(
    sql<StoredNote>`SELECT path, body, updated_at AS "updatedAt" FROM quack_notes
      WHERE path = ${path}`,
    (rows) => rows[0],
  );

/** A note as this batch leaves it: put, removed, or as stored. */
const stored = (batch: Batch, path: string) =>
  batch.removed.has(path) || batch.notes.has(path)
    ? Effect.succeed(batch.notes.get(path))
    : selectStored(batch.sql, path);

/** A task and its note: this batch's copy first, else the indexed one. */
const findTask = Effect.fn("BlockTasks.findTask")(function* (batch: Batch, id: string) {
  for (const note of batch.notes.values()) {
    const task = taskFromNote(note);
    if (task?.id === id) return { note, task };
  }
  const [row] = yield* batch.sql<{ readonly path: string | null }>`
    SELECT note_path AS path FROM quack_tasks WHERE id = ${id}`;
  const note = row?.path == null ? undefined : yield* stored(batch, row.path);
  const task = note === undefined ? null : taskFromNote(note);
  return note === undefined || task === null ? undefined : { note, task };
});

const takenPaths = Effect.fn("BlockTasks.takenPaths")(function* (batch: Batch) {
  if (batch.taken !== null) return batch.taken;
  const rows = yield* batch.sql<{ readonly path: string }>`SELECT path FROM quack_notes`;
  const paths = [...rows.map((row) => row.path), ...batch.notes.keys()];
  batch.taken = new Set(paths.map((path) => path.toLowerCase()));
  return batch.taken;
});

const drop = (batch: Batch, path: string) => {
  batch.notes.delete(path);
  batch.removed.add(path);
};

/** Writes a task note, renamed when the title moved its path. */
const putTask = Effect.fn("BlockTasks.putTask")(function* (
  batch: Batch,
  note: StoredNote,
  task: NoteTask,
  origin: string,
) {
  const taken = yield* takenPaths(batch);
  const path = renamedTaskPath(note.path, task, taken);
  if (path !== note.path) drop(batch, note.path);
  taken.add(path.toLowerCase());
  const body = withOrigin(taskNoteBody(task, note.body), origin);
  batch.notes.set(path, { path, body, updatedAt: batch.now });
});

const iso = (millis: number) => DateTime.formatIso(DateTime.makeUnsafe(millis));

/** The block's checkbox and text become the task's status and title. */
const updateFromBlock = Effect.fn("BlockTasks.updateFromBlock")(function* (
  batch: Batch,
  id: string,
  block: TaskBlock,
  origin: string,
) {
  const found = yield* findTask(batch, id);
  if (found === undefined) return;
  const { note, task } = found;
  const status = block.done ? "Done" : "To Do";
  const title = safeFileName(block.title);
  const sameOrigin = parseFrontmatter(note.body).props.origine === origin;
  if (task.status === status && task.title === title && sameOrigin) return;
  const completedAt =
    status === task.status ? task.completedAt : block.done ? iso(batch.now) : null;
  yield* putTask(batch, note, { ...task, status, title, completedAt }, origin);
});

const createFromBlock = Effect.fn("BlockTasks.createFromBlock")(function* (
  batch: Batch,
  block: TaskBlock,
  origin: string,
) {
  const id = QuackTaskId.make(yield* randomUuidV4);
  const at = iso(batch.now);
  const fields: TaskNoteFields = {
    id,
    projectId: null,
    description: "",
    status: block.done ? "Done" : "To Do",
    kind: "task",
    tags: [],
    notBefore: null,
    due: null,
    createdBy: "user",
    sourceThreadId: null,
    createdAt: at,
    completedAt: block.done ? at : null,
    archivedAt: null,
  };
  const path = taskNotePath("task", block.title, yield* takenPaths(batch));
  batch.taken?.add(path.toLowerCase());
  const body = withOrigin(taskNoteBody(fields), origin);
  batch.notes.set(path, { path, body, updatedAt: batch.now });
  return id;
});

/** Deletes a task (its schedule entries go with its index row); `origin` guards a moved block. */
const deleteTask = Effect.fn("BlockTasks.deleteTask")(function* (
  batch: Batch,
  id: string,
  origin?: string,
) {
  const found = yield* findTask(batch, id);
  if (found === undefined) return;
  if (origin !== undefined && parseFrontmatter(found.note.body).props.origine !== origin) return;
  drop(batch, found.note.path);
});

interface NoteScan {
  readonly path: string;
  /** Marker lines as they were stored, to tell an edit from a stale copy. */
  readonly before: ReadonlyMap<string, string>;
  /** Stored task blocks missing from the new body: a block that lost its marker takes one. */
  readonly orphans: Array<string>;
}

/** One task line after the block side wins; returns the line's new text. */
const syncLine = Effect.fn("BlockTasks.syncLine")(function* (
  batch: Batch,
  scan: NoteScan,
  line: TaskLine,
) {
  const { task, text } = line;
  if (task.id !== null && !task.tagged) {
    yield* deleteTask(batch, task.id);
    return plainBlockText(text);
  }
  if (task.id !== null) {
    if (scan.before.get(task.id) !== text) yield* updateFromBlock(batch, task.id, task, scan.path);
    return text;
  }
  if (task.title === "") return text;
  const reused = scan.orphans.shift();
  if (reused !== undefined) yield* updateFromBlock(batch, reused, task, scan.path);
  return markTaskBlock(text, reused ?? (yield* createFromBlock(batch, task, scan.path)));
});

/** Block → task for one saved note (not a task note itself). */
const syncNoteBlocks = Effect.fn("BlockTasks.syncNoteBlocks")(function* (
  batch: Batch,
  note: StoredNote,
) {
  const previous = yield* selectStored(batch.sql, note.path);
  const before = new Map(
    taskLines(previous?.body ?? "").flatMap((line) =>
      line.task.id === null ? [] : [[line.task.id, line.text] as const],
    ),
  );
  if (!MAY_HAVE_TASKS.test(note.body) && before.size === 0) return;
  const found = taskLines(note.body);
  const present = new Set(found.map((line) => line.task.id));
  const scan = {
    path: note.path,
    before,
    orphans: [...before.keys()].filter((id) => !present.has(id)),
  };
  const lines = note.body.split("\n");
  for (const line of found) lines[line.index] = line.head + (yield* syncLine(batch, scan, line));
  for (const id of scan.orphans) yield* deleteTask(batch, id, note.path);
  const body = lines.join("\n");
  if (body !== note.body) batch.notes.set(note.path, { ...note, body });
});

/** Task → block: the origin block follows the task's status and title; a lost block unlinks. */
const syncOrigin = Effect.fn("BlockTasks.syncOrigin")(function* (batch: Batch, note: StoredNote) {
  const origin = parseFrontmatter(note.body).props.origine;
  const task = taskFromNote(note);
  if (origin === undefined || origin === "" || task === null) return;
  const source = yield* stored(batch, origin);
  const line = source && taskLines(source.body).find((each) => each.task.id === task.id);
  if (source === undefined || line === undefined) {
    batch.notes.set(note.path, { ...note, body: withOrigin(note.body, null) });
    return;
  }
  const done = task.status === "Done";
  if (line.task.done === done && safeFileName(line.task.title) === task.title) return;
  const lines = source.body.split("\n");
  const text = taskBlockText({ done, title: task.title, tags: line.task.tags, id: task.id });
  lines[line.index] = line.head + text;
  batch.notes.set(origin, { ...source, body: lines.join("\n"), updatedAt: batch.now });
});

/**
 * Links #task blocks and their tasks for one batch. The notes to put come back with the batch's
 * own notes first (rewritten in place), then the task and origin notes it touched.
 */
export const linkTaskBlocks = Effect.fn("BlockTasks.link")(function* (
  sql: SqlClient.SqlClient,
  put: ReadonlyArray<StoredNote>,
  remove: ReadonlyArray<string>,
  now: number,
) {
  const removed = new Set(remove);
  const notes = new Map(
    put.filter((note) => !removed.has(note.path)).map((note) => [note.path, note]),
  );
  const batch: Batch = { sql, notes, removed, now, taken: null };
  for (const note of notes.values())
    if (taskFromNote(note) === null) yield* syncNoteBlocks(batch, note);
  for (const note of batch.notes.values()) yield* syncOrigin(batch, note);
  return { put: [...batch.notes.values()], remove: [...batch.removed] };
});
