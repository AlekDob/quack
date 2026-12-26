// Ported from Alek Notes (src/lib/spatial.ts). Every block has a stable address in the URL (?b=0.2):
// the real hierarchy is the nesting of blocks inside a note. [[links]] and backlinks are not parents.
import { noteLinks } from "@t3tools/contracts/quack/notes";
import { withoutTaskMarker } from "@t3tools/shared/quackTaskBlocks";

import { parseBlocks, subtreeEnd, type Block } from "./blocks";
import { parseFrontmatter } from "./frontmatter";

/** Sibling-index address of every item block ("0.2" = third child of the first item), null for raw. */
export function addressMap(blocks: readonly Block[]): (string | null)[] {
  const counters: number[] = [];
  return blocks.map((block) => {
    if (block.kind !== "item") return null;
    counters.length = block.depth + 1;
    counters[block.depth] = (counters[block.depth] ?? -1) + 1;
    return Array.from({ length: block.depth + 1 }, (_, i) => counters[i] ?? 0).join(".");
  });
}

/** Index of the block at `address`, or -1 when it no longer exists. */
export function indexOfAddress(blocks: readonly Block[], address: string): number {
  const parts = address.split(".").map(Number);
  if (!address || parts.some((n) => !Number.isInteger(n) || n < 0)) return -1;
  let from = 0;
  let to = blocks.length;
  let found = -1;
  for (const [level, n] of parts.entries()) {
    found = childIndexes(blocks, from, to, level)[n] ?? -1;
    if (found < 0) return -1;
    from = found + 1;
    to = subtreeEnd(blocks, found);
  }
  return found;
}

function childIndexes(blocks: readonly Block[], from: number, to: number, level: number) {
  const depth = level === 0 ? minItemDepth(blocks) : (blocks[from - 1]?.depth ?? 0) + 1;
  const out: number[] = [];
  for (let i = from; i < to; i++) {
    if (blocks[i]?.kind === "item" && blocks[i]?.depth === depth) out.push(i);
  }
  return out;
}

const minItemDepth = (blocks: readonly Block[]) =>
  Math.min(...blocks.filter((b) => b.kind === "item").map((b) => b.depth), 0);

/** Ancestors of a block, outermost first (for the breadcrumb). */
export function blockAncestors(blocks: readonly Block[], index: number): number[] {
  const out: number[] = [];
  let depth = blocks[index]?.depth ?? 0;
  for (let i = index - 1; i >= 0 && depth > 0; i--) {
    const block = blocks[i];
    if (block?.kind === "item" && block.depth < depth) {
      out.unshift(i);
      depth = block.depth;
    }
  }
  return out;
}

/** Short plain label for a block: no markdown, no [[ ]], about 40 characters. */
export function blockLabel(text: string, empty: string): string {
  const plain = withoutTaskMarker(text)
    .replace(/^\[[ xX]\]\s+/, "")
    .replace(
      /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g,
      (_m, title: string, alias?: string) => alias ?? title,
    )
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[*_`#]/g, "")
    .trim();
  return plain.length > 40 ? `${plain.slice(0, 38).trimEnd()}…` : plain || empty;
}

/** Ids on the DOM (data-node) that the arrival highlight and the zoom transition look for. */
export const nodeId = {
  note: (path: string) => `note:${path}`,
  block: (address: string) => `blk:${address}`,
};

/** Blocks exactly as the editor sees them (no frontmatter), so addresses match the URL. */
export const noteBlocks = (body: string) => parseBlocks(parseFrontmatter(body).content);

/** Address of the first block that links `title` (backlink arrival), or null. */
export function citingAddress(body: string, title: string): string | null {
  const blocks = noteBlocks(body);
  const addresses = addressMap(blocks);
  const needle = title.toLowerCase();
  const index = blocks.findIndex((b, i) => addresses[i] && noteLinks(b.text).includes(needle));
  return index < 0 ? null : (addresses[index] ?? null);
}
