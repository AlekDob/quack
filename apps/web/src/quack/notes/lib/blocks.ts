// Adapted from Alek Notes, src/lib/blocks.ts
// A Logseq-style outliner on plain markdown: every list item is a nestable block; everything
// else (headings, paragraphs, code) stays a "raw" block. Untouched blocks serialize byte for byte.
import { splitTaskMarker } from "@t3tools/shared/quackNotes";

const ITEM_RE = /^(\s*)([-*+]|\d+[.)])\s(.*)$/;
const FENCE_RE = /^\s*(```|~~~)/;

export interface Block {
  readonly id: string;
  readonly kind: "item" | "raw";
  readonly depth: number;
  readonly text: string;
  /** Original leading whitespace + marker; null once the block is moved or created. */
  readonly prefix: string | null;
  readonly marker: string;
}

let seq = 0;
const newId = () => `b${++seq}`;

export function parseBlocks(content: string): Block[] {
  const blocks: Block[] = [];
  const indents: number[] = [];
  let inFence = false;
  for (const line of content.split("\n")) {
    const match = inFence ? null : ITEM_RE.exec(line);
    if (FENCE_RE.test(line)) inFence = !inFence;
    if (!match) {
      pushRaw(blocks, line);
      continue;
    }
    const indent = match[1]!.replace(/\t/g, "    ").length;
    while (indents.length > 0 && indents.at(-1)! > indent) indents.pop();
    if (indents.length === 0 || indent > indents.at(-1)!) indents.push(indent);
    const prefix = `${match[1]}${match[2]}`;
    blocks.push({
      id: newId(),
      kind: "item",
      depth: indents.length - 1,
      text: match[3]!,
      prefix,
      marker: match[2]!,
    });
  }
  return blocks;
}

function pushRaw(blocks: Block[], line: string) {
  const last = blocks.at(-1);
  if (last?.kind === "raw") blocks[blocks.length - 1] = { ...last, text: `${last.text}\n${line}` };
  else blocks.push({ id: newId(), kind: "raw", depth: 0, text: line, prefix: null, marker: "" });
}

export const serializeBlocks = (blocks: readonly Block[]) => blocks.map(serializeBlock).join("\n");

function serializeBlock(block: Block): string {
  if (block.kind === "raw") return block.text;
  const head =
    block.prefix ?? `${"  ".repeat(block.depth)}${/^\d/.test(block.marker) ? block.marker : "-"}`;
  return `${head} ${block.text}`;
}

const makeItem = (depth: number, text = ""): Block => ({
  id: newId(),
  kind: "item",
  depth,
  text,
  prefix: null,
  marker: "-",
});

/** End (exclusive) of the range covering a block and its nested children. */
export function subtreeEnd(blocks: readonly Block[], index: number): number {
  const depth = blocks[index]!.depth;
  let end = index + 1;
  while (end < blocks.length && blocks[end]!.kind === "item" && blocks[end]!.depth > depth) end++;
  return end;
}

/** Indent (+1) or outdent (-1) a block with its children; minDepth keeps a zoomed view's children inside it. */
export function shiftBlock(
  blocks: readonly Block[],
  index: number,
  delta: 1 | -1,
  minDepth = 0,
): readonly Block[] {
  const block = blocks[index]!;
  if (block.kind !== "item") return blocks;
  const prev = blocks[index - 1];
  const maxDepth = prev?.kind === "item" ? prev.depth + 1 : 0;
  const target = block.depth + delta;
  if (target < minDepth || target > maxDepth) return blocks;
  const end = subtreeEnd(blocks, index);
  return blocks.map((item, i) =>
    i >= index && i < end ? { ...item, depth: item.depth + delta, prefix: null } : item,
  );
}

export const hasChildren = (blocks: readonly Block[], index: number) =>
  subtreeEnd(blocks, index) > index + 1;

export interface Edit {
  readonly blocks: readonly Block[];
  readonly focus: { readonly id: string; readonly caret: number } | null;
}

export const updateText = (blocks: readonly Block[], id: string, text: string) =>
  blocks.map((block) => (block.id === id ? { ...block, text } : block));

const ONLY_TAGS = /^(?:\s*#[\p{L}][\p{L}\d_-]*)+\s*$/u;

/** Enter: split at the caret; the new block becomes the first child if the block has children (Logseq). */
export function splitBlock(blocks: readonly Block[], index: number, at: number): Edit {
  const block = blocks[index]!;
  // The hidden task marker stays with the block that owns the task, wherever the caret is.
  const [text, marker] = splitTaskMarker(block.text);
  // A tag picked from the menu sits after the caret: Enter must not carry it to the new block.
  const caret = ONLY_TAGS.test(text.slice(at)) ? text.length : Math.min(at, text.length);
  const depth = hasChildren(blocks, index) ? block.depth + 1 : block.depth;
  const next = makeItem(depth, text.slice(caret).trimStart());
  const out = [...blocks];
  out.splice(index, 1, { ...block, text: text.slice(0, caret) + marker }, next);
  return { blocks: out, focus: { id: next.id, caret: 0 } };
}

/** Backspace at start: an empty block is removed, otherwise merged into the previous item. */
export function joinWithPrevious(blocks: readonly Block[], index: number): Edit | null {
  const prev = blocks[index - 1];
  if (!prev || prev.kind !== "item") return null;
  const block = blocks[index]!;
  const out = blocks.filter((_, i) => i !== index);
  const [text, marker] = splitTaskMarker(prev.text);
  out[index - 1] = { ...prev, text: text + block.text + marker };
  return { blocks: out, focus: { id: prev.id, caret: text.length } };
}

/** Append a top-level block, before a trailing blank line so no gap is added. */
export function appendItem(blocks: readonly Block[]): Edit {
  const item = makeItem(0);
  const last = blocks.at(-1);
  const at = last?.kind === "raw" && !last.text.trim() ? blocks.length - 1 : blocks.length;
  const out = [...blocks];
  out.splice(at, 0, item);
  return { blocks: out, focus: { id: item.id, caret: 0 } };
}

/** Zoomed view: new last child of `parent` (or first child when `first`). */
export function insertChild(blocks: readonly Block[], parent: number, first = false): Edit {
  const item = makeItem(blocks[parent]!.depth + 1);
  const out = [...blocks];
  out.splice(first ? parent + 1 : subtreeEnd(blocks, parent), 0, item);
  return { blocks: out, focus: { id: item.id, caret: 0 } };
}

/** Blocks hidden because an ancestor is collapsed. */
export function hiddenIds(blocks: readonly Block[], collapsed: ReadonlySet<string>): Set<string> {
  const hidden = new Set<string>();
  blocks.forEach((block, i) => {
    if (!collapsed.has(block.id) || hidden.has(block.id)) return;
    for (let j = i + 1; j < subtreeEnd(blocks, i); j++) hidden.add(blocks[j]!.id);
  });
  return hidden;
}

/**
 * Un blocco lasciato vuoto sparisce (Logseq/Tana). Kept when it has children, is the zoomed block
 * (`root`) or is the only block in view (`lo`..`hi`). The new blocks, or null when nothing changes.
 */
export function removeEmptyBlock(
  blocks: readonly Block[],
  id: string,
  { lo = 0, hi = blocks.length, root = -1 }: { lo?: number; hi?: number; root?: number } = {},
): readonly Block[] | null {
  const index = blocks.findIndex((block) => block.id === id);
  const block = blocks[index];
  if (!block || block.kind !== "item" || block.text.trim() || index === root) return null;
  if (hasChildren(blocks, index)) return null;
  const inView = blocks.filter(
    (item, i) => item.kind === "item" && i >= lo && i < hi && i !== root,
  );
  return inView.length > 1 ? blocks.filter((item) => item.id !== id) : null;
}

/**
 * The blocks of `content` (changed by the server), keeping the ids of the blocks that stayed in
 * place, so focus and collapsed state survive. Same count: by position; else by equal text at the
 * same distance from the start or the end.
 */
export function adoptBlocks(old: readonly Block[], content: string): Block[] {
  const next = parseBlocks(content);
  const shift = next.length - old.length;
  return next.map((block, i) => {
    const same =
      shift === 0
        ? old[i]
        : [old[i], old[i - shift]].find(
            (each) => each?.text === block.text && each.kind === block.kind,
          );
    return same ? { ...block, id: same.id } : block;
  });
}
