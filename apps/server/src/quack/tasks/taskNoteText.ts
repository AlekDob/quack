// A task is a note: `tipo: task` (or `routine`) in `Task/` (or `Routine/`), its title the note's
// title, its description the text under the frontmatter. These pure helpers turn one into the
// other; the frontmatter keys are the ones older builds already wrote, so their notes still read.
import { ProjectId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { noteTitleFromPath } from "@t3tools/contracts/quack/notes";
import {
  QuackDate,
  QuackTaskId,
  type QuackTask,
  type QuackTaskKind,
} from "@t3tools/contracts/quack/planner";
import * as DateTime from "effect/DateTime";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

const FENCE = "---";
const PROP_LINE = /^([A-Za-zÀ-ÿ0-9_-]+):\s?(.*)$/;
const LIST_ITEM = /^\s+-\s+(.*)$/;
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

export interface Frontmatter {
  readonly props: Readonly<Record<string, string>>;
  /** Raw lines between the fences, kept verbatim. */
  readonly lines: ReadonlyArray<string>;
  /** The markdown after the frontmatter (the whole body when there is none). */
  readonly content: string;
}

function unquote(value: string): string {
  if (/^"[\s\S]*"$/.test(value) && value.length >= 2) {
    try {
      return String(JSON.parse(value));
    } catch {
      return value.slice(1, -1);
    }
  }
  if (/^'[\s\S]*'$/.test(value) && value.length >= 2) return value.slice(1, -1).replace(/''/g, "'");
  return value;
}

// YAML reads [[x]] as a nested list and "a: b" as a map: those values are quoted.
const quote = (value: string) =>
  /^[[{#&*!|>'"%@`-]|: | #|:$/.test(value) ? JSON.stringify(value) : value;

const keyOf = (line: string) => PROP_LINE.exec(line)?.[1]?.toLowerCase();

function parseFrontmatter(body: string): Frontmatter {
  const lines = body.split("\n");
  const end = lines[0]?.trim() === FENCE ? lines.indexOf(FENCE, 1) : -1;
  if (end === -1) return { props: {}, lines: [], content: body };
  const inner = lines.slice(1, end);
  const props: Record<string, string> = {};
  for (const line of inner) {
    const match = PROP_LINE.exec(line);
    if (match) props[match[1]!.toLowerCase()] = unquote(match[2]!.trim());
  }
  return { props, lines: inner, content: lines.slice(end + 1).join("\n") };
}

const joinFrontmatter = (lines: ReadonlyArray<string>, content: string) =>
  lines.length === 0
    ? content.replace(/^\n/, "")
    : `${FENCE}\n${lines.join("\n")}\n${FENCE}\n${content}`;

/** Every entry of a frontmatter list (`key: [a, b]`, `key: a, b` or a YAML "  - a" list). */
function frontmatterList(lines: ReadonlyArray<string>, key: string): Array<string> {
  const at = lines.findIndex((line) => keyOf(line) === key);
  if (at < 0) return [];
  const inline = unquote((PROP_LINE.exec(lines[at]!)?.[2] ?? "").trim())
    .replace(/^\[|\]$/g, "")
    .split(",");
  const items: Array<string> = [];
  for (let index = at + 1; LIST_ITEM.test(lines[index] ?? ""); index++)
    items.push(LIST_ITEM.exec(lines[index]!)![1]!);
  return [...inline, ...items].map((value) => unquote(value.trim())).filter(Boolean);
}

/** A file name that still reads like the title; Brain's paths cannot hold these characters. */
export const safeFileName = (title: string) =>
  title
    .replace(/[\\/:*?"<>|#^[\]]/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^\.+/, "")
    .trim()
    .slice(0, 120) || "Senza titolo";

/** `base.md`, or `base 2.md` and up when taken (`taken` holds lower-case paths). */
function freePath(base: string, taken: ReadonlySet<string>): string {
  let path = `${base}.md`;
  for (let index = 2; taken.has(path.toLowerCase()); index++) path = `${base} ${index}.md`;
  return path;
}

/** The task as its note holds it: everything but the queue order, which lives in the row. */
export type TaskNoteFields = Omit<QuackTask, "rank" | "title" | "updatedAt" | "notePath">;
export interface NoteTask extends Omit<QuackTask, "rank" | "notePath"> {
  readonly notePath: string;
}

const isTaskId = Schema.is(QuackTaskId);
const valid = <T>(is: (value: unknown) => value is T, value: string | undefined) =>
  value !== undefined && is(value) ? value : null;
const validIso = (value: string | undefined) =>
  value === undefined
    ? null
    : Option.getOrNull(Option.map(DateTime.make(value), DateTime.formatIso));

/** `task` or `routine` when the note's `tipo` makes it one, else null. */
export function taskKindOf(body: string): QuackTaskKind | null {
  const type = (parseFrontmatter(body).props.tipo ?? "").replace(/^#/, "").trim().toLowerCase();
  return type === "task" ? "task" : type === "routine" ? "routine" : null;
}

/** Tags as the planner keeps them: trimmed, unique, at most 20 of 60 characters. */
const plannerTags = (lines: ReadonlyArray<string>) =>
  [...new Set(frontmatterList(lines, "tags").map((tag) => tag.trim().slice(0, 60).trim()))]
    .filter((tag) => tag !== "")
    .slice(0, 20);

/** The task a note holds, or null when it is not a task note. Bad values fall back to empty. */
export function taskFromNote(note: {
  readonly path: string;
  readonly body: string;
  readonly updatedAt: string;
}): NoteTask | null {
  const kind = taskKindOf(note.body);
  const { props, lines, content } = parseFrontmatter(note.body);
  const id = valid(isTaskId, props.task_id);
  if (kind === null || id === null) return null;
  const status = [STATO_DONE, "done"].includes(props.stato?.trim().toLowerCase() ?? "")
    ? "Done"
    : "To Do";
  return {
    id,
    notePath: note.path,
    projectId: valid(Schema.is(ProjectId), props.progetto),
    title: noteTitleFromPath(note.path).trim().slice(0, 300) || "Senza titolo",
    description: content.replace(/^\n+/, "").trimEnd().slice(0, 20_000),
    status,
    kind,
    tags: plannerTags(lines),
    notBefore: valid(Schema.is(QuackDate), props.non_prima),
    due: valid(Schema.is(QuackDate), props.scadenza),
    createdBy: props.creato_da?.trim() || "user",
    sourceThreadId: valid(Schema.is(ThreadId), props.thread),
    createdAt: validIso(props.creato) ?? note.updatedAt,
    updatedAt: note.updatedAt,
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
    dropping = TASK_KEYS.has(keyOf(line) ?? "");
    if (!dropping) kept.push(line);
  }
  return kept;
}

const taskProps = (task: TaskNoteFields): Record<string, string | null> => ({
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
});

/** The note body for a task. An existing note keeps its other frontmatter (`origine`, user keys). */
export function taskNoteBody(task: TaskNoteFields, previous?: string) {
  const lines = Object.entries(taskProps(task)).flatMap(([key, value]) =>
    value === null || value === "" ? [] : [`${key}: ${quote(value)}`],
  );
  const kept = previous === undefined ? [] : withoutTaskKeys(parseFrontmatter(previous).lines);
  const tags =
    task.tags.length === 0 ? [] : ["tags:", ...task.tags.map((tag) => `  - ${quote(tag)}`)];
  const content = task.description.trim() === "" ? "" : `${task.description.trimEnd()}\n`;
  return joinFrontmatter([...lines, ...kept, ...tags], content);
}

const taskFolder = (kind: QuackTaskKind) => (kind === "task" ? "Task" : "Routine");

/** Where a new task note with this title goes; `taken` holds lower-case paths. */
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

/** A task note written without a valid `task_id` (from Brain or an agent). */
export const needsTaskId = (body: string) =>
  taskKindOf(body) !== null && !isTaskId(parseFrontmatter(body).props.task_id);

/** The body with `task_id: id` under `tipo`, any invalid one dropped. */
export function withTaskId(body: string, id: string): string {
  const { lines, content } = parseFrontmatter(body);
  const kept = lines.filter((line) => keyOf(line) !== "task_id");
  const at = kept.findIndex((line) => keyOf(line) === "tipo");
  return joinFrontmatter(
    [...kept.slice(0, at + 1), `task_id: ${id}`, ...kept.slice(at + 1)],
    content,
  );
}

/** The note whose #task block is this task (`origine`), or null. */
export const originOf = (body: string) => parseFrontmatter(body).props.origine?.trim() || null;

/** The body with `origine: <path>`, or without it. */
export function withOrigin(body: string, origin: string | null): string {
  const { lines, content } = parseFrontmatter(body);
  const kept = lines.filter((line) => keyOf(line) !== "origine");
  return joinFrontmatter(origin === null ? kept : [...kept, `origine: ${quote(origin)}`], content);
}
