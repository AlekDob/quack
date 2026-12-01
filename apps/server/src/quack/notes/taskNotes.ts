// A task is a note: `tipo: task` (or `routine`) in `Task/` (or `Routine/`), its title the note's
// title, its description the text under the frontmatter. These helpers turn one into the other.
import {
  ProjectId,
  QuackDate,
  QuackTaskId,
  ThreadId,
  type QuackTask,
  type QuackTaskKind,
} from "@t3tools/contracts";
import * as DateTime from "effect/DateTime";
import * as Schema from "effect/Schema";

import {
  asSupertag,
  freePath,
  frontmatterList,
  joinFrontmatter,
  parseFrontmatter,
  quote,
  safeFileName,
  supertagFolder,
  titleFromPath,
} from "./noteText.ts";
import type { StoredNote } from "./paperoNotes.ts";

/** The task as its note holds it: everything but the queue order, which lives in the index. */
export type TaskNoteFields = Omit<QuackTask, "rank" | "title" | "updatedAt">;
export interface NoteTask extends Omit<QuackTask, "rank"> {
  readonly notePath: string;
}

const STATO_DONE = "fatto";
const STATO_OPEN = "da fare";
const TASK_KEYS = new Set([
  "tipo",
  "task_id",
  "stato",
  "progetto",
  "non_prima",
  "scadenza",
  "completato",
  "archiviato",
  "creato",
  "creato_da",
  "thread",
  "tags",
]);
const PROP_KEY = /^([A-Za-zÀ-ÿ0-9_-]+):/;
const LIST_ITEM = /^\s+-\s/;

const isTaskId = Schema.is(QuackTaskId);
const isDate = Schema.is(QuackDate);
const isProject = Schema.is(ProjectId);
const isThread = Schema.is(ThreadId);
const isIso = (value: string) => !Number.isNaN(Date.parse(value));

const valid = <T extends string>(is: (value: unknown) => value is T, value: string | undefined) =>
  value !== undefined && is(value) ? value : null;
const validIso = (value: string | undefined) =>
  value !== undefined && isIso(value) ? value : null;

/** `task` or `routine` when the note's `tipo` makes it one, else null. */
function noteTaskKind(body: string): QuackTaskKind | null {
  const type = asSupertag(parseFrontmatter(body).props.tipo);
  return type === "Task" ? "task" : type === "Routine" ? "routine" : null;
}

const taskFolder = (kind: QuackTaskKind) => supertagFolder(kind === "task" ? "Task" : "Routine");

/** Where a task note with this title goes; `taken` holds lower-case paths. */
export const taskNotePath = (kind: QuackTaskKind, title: string, taken: ReadonlySet<string>) =>
  freePath(`${taskFolder(kind)}/${safeFileName(title)}`, taken);

/** The path after a title or kind change: the same one, or a free one in the task folder. */
export function renamedTaskPath(
  path: string,
  task: Pick<QuackTask, "kind" | "title">,
  taken: ReadonlySet<string>,
) {
  const wanted = `${taskFolder(task.kind)}/${safeFileName(task.title)}.md`;
  if (wanted.toLowerCase() === path.toLowerCase()) return path;
  const others = new Set(taken);
  others.delete(path.toLowerCase());
  return taskNotePath(task.kind, task.title, others);
}

/** Tags as the planner keeps them: trimmed, unique, at most 20 of 60 characters. */
const plannerTags = (lines: ReadonlyArray<string>) =>
  [...new Set(frontmatterList(lines, "tags").map((tag) => tag.trim().slice(0, 60).trim()))]
    .filter((tag) => tag !== "")
    .slice(0, 20);

/** The task a note holds, or null when it is not a task note. Bad values fall back to empty. */
export function taskFromNote(note: StoredNote): NoteTask | null {
  const kind = noteTaskKind(note.body);
  const frontmatter = parseFrontmatter(note.body);
  const { props } = frontmatter;
  const id = valid(isTaskId, props.task_id);
  if (kind === null || id === null) return null;
  const status = props.stato?.trim().toLowerCase() === STATO_DONE ? "Done" : "To Do";
  const updatedAt = DateTime.formatIso(DateTime.makeUnsafe(note.updatedAt));
  return {
    id,
    notePath: note.path,
    projectId: valid(isProject, props.progetto),
    title: titleFromPath(note.path).trim().slice(0, 300) || "Senza titolo",
    description: frontmatter.content.replace(/^\n+/, "").trimEnd().slice(0, 20_000),
    status,
    kind,
    tags: plannerTags(frontmatter.lines),
    notBefore: valid(isDate, props.non_prima),
    due: valid(isDate, props.scadenza),
    createdBy: props.creato_da?.trim() || "user",
    sourceThreadId: valid(isThread, props.thread),
    createdAt: validIso(props.creato) ?? updatedAt,
    updatedAt,
    completedAt: status === "Done" ? validIso(props.completato) : null,
    archivedAt: validIso(props.archiviato),
  };
}

/** Frontmatter lines without the planner's keys (and their "  - x" items). */
function withoutTaskKeys(lines: ReadonlyArray<string>) {
  const kept: Array<string> = [];
  let dropping = false;
  for (const line of lines) {
    if (dropping && LIST_ITEM.test(line)) continue;
    dropping = TASK_KEYS.has(PROP_KEY.exec(line)?.[1]?.toLowerCase() ?? "");
    if (!dropping) kept.push(line);
  }
  return kept;
}

/**
 * The note body for a task. An existing note keeps its other frontmatter (readers, user fields);
 * `readers` sets `agenti` on a new note only.
 */
export function taskNoteBody(task: TaskNoteFields, previous?: string, readers?: string) {
  const props: Record<string, string | null> = {
    tipo: task.kind,
    task_id: task.id,
    stato: task.status === "Done" ? STATO_DONE : STATO_OPEN,
    progetto: task.projectId,
    non_prima: task.notBefore,
    scadenza: task.due,
    completato: task.completedAt,
    archiviato: task.archivedAt,
    creato: task.createdAt,
    creato_da: task.createdBy,
    thread: task.sourceThreadId,
  };
  const lines = Object.entries(props).flatMap(([key, value]) =>
    value === null || value === "" ? [] : [`${key}: ${quote(value)}`],
  );
  const kept =
    previous === undefined
      ? readers === undefined
        ? []
        : [`agenti: [${readers}]`]
      : withoutTaskKeys(parseFrontmatter(previous).lines);
  const tags =
    task.tags.length === 0 ? [] : ["tags:", ...task.tags.map((tag) => `  - ${quote(tag)}`)];
  const content = task.description.trim() === "" ? "" : `${task.description.trimEnd()}\n`;
  return joinFrontmatter([...lines, ...kept, ...tags], content);
}

/** A task note written without a valid `task_id` (from the Notes page or an agent). */
export const needsTaskId = (body: string) =>
  noteTaskKind(body) !== null && !isTaskId(parseFrontmatter(body).props.task_id);

/** The body with `task_id: id` under `tipo`, any invalid one dropped. */
export function withTaskId(body: string, id: string): string {
  const { lines, content } = parseFrontmatter(body);
  const kept = lines.filter((line) => PROP_KEY.exec(line)?.[1]?.toLowerCase() !== "task_id");
  const at = kept.findIndex((line) => PROP_KEY.exec(line)?.[1]?.toLowerCase() === "tipo");
  return joinFrontmatter(
    [...kept.slice(0, at + 1), `task_id: ${id}`, ...kept.slice(at + 1)],
    content,
  );
}

/** The body with `origine: <path>`, the note whose #task block is this task, or without it. */
export function withOrigin(body: string, origin: string | null): string {
  const { lines, content } = parseFrontmatter(body);
  const kept = lines.filter((line) => PROP_KEY.exec(line)?.[1]?.toLowerCase() !== "origine");
  return joinFrontmatter(origin === null ? kept : [...kept, `origine: ${quote(origin)}`], content);
}
