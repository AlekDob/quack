// Quack Brain: a list block tagged #task is a planner task. The server links it with an
// Obsidian-style block id at the end of the line, `^t-<task id>`, which stays after the tag is
// removed until the server unlinks it. Shared by the server (sync) and the web editor (display).
const TASK_TAG = /(^|\s)#task(?![\p{L}\p{N}_/-])/iu;
const TASK_MARKER = /\s*\^t-([\w-]+)\s*$/;
const CHECKBOX = /^\[( |x|X)\]\s+/;
const BLOCK_TAG = /(^|\s)#[\p{L}\p{N}_/-]+/gu;

export interface TaskBlock {
  /** Carries #task. */
  readonly tagged: boolean;
  /** The linked task's id, from the `^t-` marker. */
  readonly id: string | null;
  readonly done: boolean;
  /** The text without checkbox, #tags and marker. */
  readonly title: string;
  /** The block's #tags as written, #task included. */
  readonly tags: ReadonlyArray<string>;
}

/** The task side of a block, or null when it has neither #task nor a marker. */
export function parseTaskBlock(text: string): TaskBlock | null {
  const id = TASK_MARKER.exec(text)?.[1] ?? null;
  const tagged = TASK_TAG.test(text);
  if (!tagged && id === null) return null;
  const rest = text.replace(TASK_MARKER, "");
  const check = CHECKBOX.exec(rest);
  const words = check ? rest.slice(check[0].length) : rest;
  return {
    tagged,
    id,
    done: check !== null && check[1] !== " ",
    title: words.replace(BLOCK_TAG, " ").replace(/\s+/g, " ").trim(),
    tags: [...words.matchAll(BLOCK_TAG)].map((match) => match[0].trim()),
  };
}

/** A new task block keeps its text: a checkbox in front when missing, the marker at the end. */
export function markTaskBlock(text: string, id: string): string {
  const rest = text.replace(TASK_MARKER, "").trimEnd();
  return `${CHECKBOX.test(rest) ? rest : `[ ] ${rest}`} ^t-${id}`;
}

/** The block line a task writes back: checkbox, title, the block's #tags, marker. */
export const taskBlockText = (task: {
  readonly done: boolean;
  readonly title: string;
  readonly tags: ReadonlyArray<string>;
  readonly id: string;
}) => `[${task.done ? "x" : " "}] ${[task.title, ...task.tags].join(" ")} ^t-${task.id}`;

/** A block that stopped being a task: no checkbox, no marker. */
export const plainBlockText = (text: string) => text.replace(TASK_MARKER, "").replace(CHECKBOX, "");

/** The text shown for a block: the task marker is hidden. */
export const withoutTaskMarker = (text: string) => text.replace(TASK_MARKER, "");

/** `[text without the marker, the marker as written ("" when none)]`. */
export function splitTaskMarker(text: string): readonly [string, string] {
  const marker = TASK_MARKER.exec(text)?.[0] ?? "";
  return [text.slice(0, text.length - marker.length), marker];
}
