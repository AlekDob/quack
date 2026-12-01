// Quack: pure helpers on a Notes body (Alek Notes' frontmatter, blocks and wiki links), shared by
// the clients. The server keeps its own copy in apps/server/src/quack/notes/noteText.ts.
import * as DateTime from "effect/DateTime";

const FENCE = "---";
const PROP_LINE = /^([A-Za-zÀ-ÿ0-9_-]+):\s?(.*)$/;
const LIST_ITEM = /^\s+-\s+(.*)$/;
const ITEM_LINE = /^(\s*)([-*+]|\d+[.)])\s(.*)$/;
const CODE_FENCE = /^\s*(```|~~~)/;
const INLINE_TOKEN = /\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|([^\]]+))?\]\]|(^|\s)#([\p{L}\p{N}_/-]+)/gu;

export const noteTitleFromPath = (path: string) =>
  (path.split("/").pop() ?? path).replace(/\.md$/i, "");

export interface NoteFrontmatter {
  /** Raw lines between the fences, kept verbatim. */
  readonly lines: ReadonlyArray<string>;
  /** The markdown after the frontmatter (the whole body when there is none). */
  readonly content: string;
}

export function splitFrontmatter(body: string): NoteFrontmatter {
  const lines = body.split("\n");
  const end = lines[0]?.trim() === FENCE ? lines.indexOf(FENCE, 1) : -1;
  if (end === -1) return { lines: [], content: body };
  return { lines: lines.slice(1, end), content: lines.slice(end + 1).join("\n") };
}

export const joinFrontmatter = (lines: ReadonlyArray<string>, content: string) =>
  lines.length === 0
    ? content.replace(/^\n/, "")
    : `${FENCE}\n${lines.join("\n")}\n${FENCE}\n${content}`;

const unquote = (value: string) => value.replace(/^(["'])(.*)\1$/, "$2");

/** The line range [start, end) of `key`, its YAML "  - x" items included; null when missing. */
function propRange(lines: ReadonlyArray<string>, key: string): [number, number] | null {
  const start = lines.findIndex((line) => PROP_LINE.exec(line)?.[1]?.toLowerCase() === key);
  if (start < 0) return null;
  let end = start + 1;
  while (end < lines.length && LIST_ITEM.test(lines[end]!)) end++;
  return [start, end];
}

/** Every entry of a frontmatter list (`key: [a, b]`, `key: a, b` or a YAML "  - a" list). */
export function frontmatterList(lines: ReadonlyArray<string>, key: string): Array<string> {
  const range = propRange(lines, key);
  if (range === null) return [];
  const [start, end] = range;
  const inline = unquote((PROP_LINE.exec(lines[start]!)?.[2] ?? "").trim())
    .replace(/^\[|\]$/g, "")
    .split(",");
  const items = lines.slice(start + 1, end).map((line) => LIST_ITEM.exec(line)?.[1] ?? "");
  return [...inline, ...items].map((value) => unquote(value.trim())).filter(Boolean);
}

/** Who reads a note (frontmatter `agenti`): every agent, none, or these Papero ids. */
export type NoteReaders = "tutti" | "nessuno" | ReadonlyArray<string>;

export function readNoteReaders(body: string): NoteReaders {
  const values = frontmatterList(splitFrontmatter(body).lines, "agenti");
  const single = values.length === 1 ? values[0]!.toLowerCase() : undefined;
  if (values.length === 0 || single === "tutti") return "tutti";
  return single === "nessuno" ? "nessuno" : values;
}

/** Writes `agenti`; `tutti` is the default, so it removes the line instead. */
export function writeNoteReaders(body: string, readers: NoteReaders): string {
  const { lines, content } = splitFrontmatter(body);
  const next = [...lines];
  const range = propRange(next, "agenti");
  if (range !== null) next.splice(range[0], range[1] - range[0]);
  const value = typeof readers === "string" ? readers : `[${readers.join(", ")}]`;
  if (readers !== "tutti") next.splice(range?.[0] ?? next.length, 0, `agenti: ${value}`);
  return joinFrontmatter(next, content);
}

/** One line of an outline: a "- " item (nestable) or raw markdown kept verbatim. */
export interface NoteBlock {
  readonly kind: "item" | "raw";
  readonly depth: number;
  readonly text: string;
  /** Original indent + marker; null once the block is moved or created. */
  readonly prefix: string | null;
}

export function parseNoteBlocks(content: string): Array<NoteBlock> {
  const blocks: Array<NoteBlock> = [];
  const indents: Array<number> = [];
  let inFence = false;
  for (const line of content.split("\n")) {
    const match = inFence ? null : ITEM_LINE.exec(line);
    if (CODE_FENCE.test(line)) inFence = !inFence;
    const last = blocks.at(-1);
    if (match === null) {
      if (last?.kind === "raw")
        blocks[blocks.length - 1] = { ...last, text: `${last.text}\n${line}` };
      else blocks.push({ kind: "raw", depth: 0, text: line, prefix: null });
      continue;
    }
    const indent = match[1]!.replace(/\t/g, "    ").length;
    while (indents.length > 0 && indents.at(-1)! > indent) indents.pop();
    if (indents.length === 0 || indent > indents.at(-1)!) indents.push(indent);
    blocks.push({
      kind: "item",
      depth: indents.length - 1,
      text: match[3]!,
      prefix: `${match[1]}${match[2]}`,
    });
  }
  return blocks;
}

export const serializeNoteBlocks = (blocks: ReadonlyArray<NoteBlock>) =>
  blocks
    .map((block) =>
      block.kind === "raw"
        ? block.text
        : `${block.prefix ?? "  ".repeat(block.depth) + "-"} ${block.text}`,
    )
    .join("\n");

/** Index after a block's last nested child. */
function subtreeEnd(blocks: ReadonlyArray<NoteBlock>, index: number): number {
  let end = index + 1;
  while (blocks[end]?.kind === "item" && blocks[end]!.depth > blocks[index]!.depth) end++;
  return end;
}

/** Indent (+1) or outdent (-1) an item with its children; out of bounds returns the same list. */
export function shiftNoteBlock(
  blocks: ReadonlyArray<NoteBlock>,
  index: number,
  delta: 1 | -1,
): ReadonlyArray<NoteBlock> {
  const block = blocks[index];
  if (block?.kind !== "item") return blocks;
  const previous = blocks[index - 1];
  const target = block.depth + delta;
  if (target < 0 || target > (previous?.kind === "item" ? previous.depth + 1 : 0)) return blocks;
  const end = subtreeEnd(blocks, index);
  return blocks.map((each, at) =>
    at >= index && at < end ? { ...each, depth: each.depth + delta, prefix: null } : each,
  );
}

export const newNoteItem = (depth = 0, text = ""): NoteBlock => ({
  kind: "item",
  depth,
  text,
  prefix: null,
});

/** Plain text, [[wiki links]] and #tags of one block, for rendering. */
export type NoteInline =
  | { readonly kind: "text"; readonly text: string }
  | { readonly kind: "link"; readonly title: string; readonly label: string }
  | { readonly kind: "tag"; readonly tag: string };

export function parseNoteInline(text: string): Array<NoteInline> {
  const parts: Array<NoteInline> = [];
  let at = 0;
  const pushText = (end: number) => {
    if (end > at) parts.push({ kind: "text", text: text.slice(at, end) });
  };
  for (const match of text.matchAll(INLINE_TOKEN)) {
    const start = match.index + (match[3]?.length ?? 0);
    pushText(start);
    if (match[1] !== undefined) {
      const title = match[1].trim();
      parts.push({ kind: "link", title, label: match[2]?.trim() || title });
    } else parts.push({ kind: "tag", tag: match[4]! });
    at = match.index + match[0].length;
  }
  pushText(text.length);
  return parts;
}

const NOTE_DAILY_FOLDER = "Daily/";
const DAILY_PATH = /^Daily\/(\d{4}-\d{2}-\d{2})\.md$/;
const ROME = DateTime.zoneMakeNamedUnsafe("Europe/Rome");

/** The journal's day in Italy, whatever the device's time zone: "2026-10-18". */
export const romeDayId = (millis: number) =>
  DateTime.formatIsoDate(DateTime.setZone(DateTime.makeUnsafe(millis), ROME));

export const dailyNotePath = (day: string) => `${NOTE_DAILY_FOLDER}${day}.md`;
export const dailyNoteDay = (path: string) => DAILY_PATH.exec(path)?.[1] ?? null;

/** Today's daily with `- text` at the end (the server's linkInDaily, for any text). */
export function appendDailyBlock(dailyBody: string | undefined, day: string, text: string): string {
  const lines = (dailyBody ?? `# ${day}\n`).trimEnd().split("\n");
  // The template ends with an empty bullet: reuse it instead of leaving a blank block above.
  if (/^-\s*$/.test(lines.at(-1) ?? "")) lines.pop();
  const head = lines.join("\n").trimEnd();
  const separator = /^\s*[-*+]\s/.test(head.split("\n").at(-1) ?? "") ? "\n" : "\n\n";
  return `${head}${separator}- ${text.trim()}\n`;
}

/** The Papero whose memory folder (`Paperi/<Name>/`) holds the note, or null. */
export const notePaperoName = (path: string) => /^Paperi\/([^/]+)\//.exec(path)?.[1] ?? null;

// A block tagged #task is a task; the server links it with an Obsidian-style block id at the end
// of the line, `^t-<task id>`, which stays after the tag is removed until the server unlinks it.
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

/** The task side of a block, or null when it neither has #task nor a marker. */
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
