// Ported from Alek Notes (src/lib/blocks.ts). A Logseq-style outliner over plain markdown: every
// list item is a nestable block, everything else (headings, paragraphs, code) stays one "raw" block.
// Untouched blocks serialize back byte for byte, so agents' notes are never reformatted.
import { splitTaskMarker } from "@t3tools/shared/quackTaskBlocks";

const ITEM_RE = /^(\s*)([-*+]|\d+[.)])\s(.*)$/;
const FENCE_RE = /^\s*(```|~~~)/;

export interface Block {
  id: string;
  kind: "item" | "raw";
  depth: number;
  text: string;
  /** Original indent and marker; null once the block moves or is new, so it is rebuilt. */
  prefix: string | null;
  marker: string;
}

export interface Edit {
  readonly blocks: Block[];
  readonly focus: { readonly id: string; readonly caret: number } | null;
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
    if (match) blocks.push(itemFromMatch(match, indents));
    else pushRaw(blocks, line);
  }
  return blocks;
}

/** Depth comes from the stack of open indents, so 2- and 4-space lists both nest by one. */
function itemFromMatch(match: RegExpExecArray, indents: number[]): Block {
  const lead = match[1] ?? "";
  const marker = match[2] ?? "-";
  const indent = lead.replace(/\t/g, "    ").length;
  while ((indents.at(-1) ?? -1) > indent) indents.pop();
  if (indent > (indents.at(-1) ?? -1)) indents.push(indent);
  return {
    id: newId(),
    kind: "item",
    depth: indents.length - 1,
    text: match[3] ?? "",
    prefix: `${lead}${marker}`,
    marker,
  };
}

function pushRaw(blocks: Block[], line: string) {
  const last = blocks.at(-1);
  if (last?.kind === "raw") last.text += `\n${line}`;
  else blocks.push({ id: newId(), kind: "raw", depth: 0, text: line, prefix: null, marker: "" });
}

export function serializeBlocks(blocks: readonly Block[]): string {
  return blocks.map(serializeBlock).join("\n");
}

function serializeBlock(block: Block): string {
  if (block.kind === "raw") return block.text;
  const marker = /^\d/.test(block.marker) ? block.marker : "-";
  const head = block.prefix ?? `${"  ".repeat(block.depth)}${marker}`;
  return `${head} ${block.text}`;
}

function makeItem(depth: number, text = ""): Block {
  return { id: newId(), kind: "item", depth, text, prefix: null, marker: "-" };
}

/** End (exclusive) of the range covering a block and its nested children. */
export function subtreeEnd(blocks: readonly Block[], index: number): number {
  const depth = blocks[index]?.depth ?? 0;
  let end = index + 1;
  while (blocks[end]?.kind === "item" && (blocks[end]?.depth ?? 0) > depth) end++;
  return end;
}

export function hasChildren(blocks: readonly Block[], index: number): boolean {
  return subtreeEnd(blocks, index) > index + 1;
}

/** Indent (+1) or outdent (-1) a block with its children; minDepth keeps a zoomed view inside it. */
export function shiftBlock(blocks: Block[], index: number, delta: 1 | -1, minDepth = 0): Block[] {
  const block = blocks[index];
  if (block?.kind !== "item") return blocks;
  const prev = blocks[index - 1];
  const maxDepth = prev?.kind === "item" ? prev.depth + 1 : 0;
  const target = block.depth + delta;
  if (target < minDepth || target > maxDepth) return blocks;
  const end = subtreeEnd(blocks, index);
  return blocks.map((b, i) =>
    i >= index && i < end ? { ...b, depth: b.depth + delta, prefix: null } : b,
  );
}

export function updateText(blocks: readonly Block[], id: string, text: string): Block[] {
  return blocks.map((b) => (b.id === id ? { ...b, text } : b));
}

/** Enter: split at the caret; the new block is the first child when the block has children. */
export function splitBlock(blocks: readonly Block[], index: number, caret: number): Edit {
  const block = blocks[index];
  if (!block) return { blocks: [...blocks], focus: null };
  // The hidden task marker stays with the block that owns the task, wherever the caret is.
  const [text, marker] = splitTaskMarker(block.text);
  const at = Math.min(caret, text.length);
  const depth = hasChildren(blocks, index) ? block.depth + 1 : block.depth;
  const next = makeItem(depth, text.slice(at).trimStart());
  const out = [...blocks];
  out.splice(index, 1, { ...block, text: text.slice(0, at) + marker }, next);
  return { blocks: out, focus: { id: next.id, caret: 0 } };
}

/** Backspace at the start: the block joins the previous item (an empty one just goes away). */
export function joinWithPrevious(blocks: readonly Block[], index: number): Edit | null {
  const prev = blocks[index - 1];
  const block = blocks[index];
  if (!block || prev?.kind !== "item") return null;
  const out = blocks.filter((_, i) => i !== index);
  const [text, marker] = splitTaskMarker(prev.text);
  out[index - 1] = { ...prev, text: text + block.text + marker };
  return { blocks: out, focus: { id: prev.id, caret: text.length } };
}

/** New top-level block, before a trailing blank line so no gap is added. */
export function appendItem(blocks: readonly Block[]): Edit {
  const item = makeItem(0);
  const last = blocks.at(-1);
  const at = last?.kind === "raw" && !last.text.trim() ? blocks.length - 1 : blocks.length;
  const out = [...blocks];
  out.splice(at, 0, item);
  return { blocks: out, focus: { id: item.id, caret: 0 } };
}

/** Zoomed view: a new last child of `parent` (first child when `first`). */
export function insertChild(blocks: readonly Block[], parent: number, first = false): Edit {
  const item = makeItem((blocks[parent]?.depth ?? -1) + 1);
  const out = [...blocks];
  out.splice(first ? parent + 1 : subtreeEnd(blocks, parent), 0, item);
  return { blocks: out, focus: { id: item.id, caret: 0 } };
}

/** Blocks hidden because an ancestor is collapsed. */
export function hiddenIds(blocks: readonly Block[], collapsed: ReadonlySet<string>): Set<string> {
  const hidden = new Set<string>();
  blocks.forEach((block, i) => {
    if (!collapsed.has(block.id) || hidden.has(block.id)) return;
    const end = subtreeEnd(blocks, i);
    for (let j = i + 1; j < end; j++) hidden.add(blocks[j]?.id ?? "");
  });
  return hidden;
}

/**
 * The blocks of `content` (rewritten by the server), keeping the ids of the blocks that stayed in
 * place so focus and folding survive. Same count: by position; else by equal text at the same
 * distance from the start or the end.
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
