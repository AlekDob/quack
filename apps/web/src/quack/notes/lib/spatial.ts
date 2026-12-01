// Adapted from Alek Notes, src/lib/spatial.ts
// Spatial navigation: every node has a stable address in the URL. The real hierarchy is the
// vault's folders plus the nesting of blocks inside a note. [[links]] and backlinks are NOT
// parents: they are history only (see OriginLink).
import { splitFrontmatter } from "@t3tools/shared/quackNotes";

import { parseBlocks, subtreeEnd, type Block } from "./blocks.ts";

/** Sibling-index path of an item block, e.g. "0.2" = third child of the first top-level item. */
export function blockAddress(blocks: readonly Block[], index: number): string {
  const path: number[] = [];
  let depth = blocks[index]!.depth;
  let count = 0;
  for (let i = index - 1; i >= -1; i--) {
    const block = blocks[i];
    if (i === -1 || (block!.kind === "item" && block!.depth < depth)) {
      path.unshift(count);
      if (i === -1) break;
      depth = block!.depth;
      count = 0;
    } else if (block!.kind === "item" && block!.depth === depth) count++;
  }
  return path.join(".");
}

/** Addresses of every block in one pass (null for raw blocks). Same result as blockAddress. */
export function addressMap(blocks: readonly Block[]): (string | null)[] {
  const counters: number[] = [];
  return blocks.map((block) => {
    if (block.kind !== "item") return null;
    counters.length = block.depth + 1;
    counters[block.depth] = (counters[block.depth] ?? -1) + 1;
    return Array.from({ length: block.depth + 1 }, (_, i) => counters[i] ?? 0).join(".");
  });
}

/** Inverse of blockAddress; -1 when the address no longer exists. */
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
  const out: number[] = [];
  const depth = level === 0 ? minItemDepth(blocks) : blocks[from - 1]!.depth + 1;
  for (let i = from; i < to; i++)
    if (blocks[i]!.kind === "item" && blocks[i]!.depth === depth) out.push(i);
  return out;
}

const minItemDepth = (blocks: readonly Block[]) =>
  Math.min(...blocks.filter((block) => block.kind === "item").map((block) => block.depth), 0);

/** Ancestors of a block, outermost first (for the breadcrumb). */
export function blockAncestors(blocks: readonly Block[], index: number): number[] {
  const out: number[] = [];
  let depth = blocks[index]!.depth;
  for (let i = index - 1; i >= 0 && depth > 0; i--) {
    if (blocks[i]!.kind === "item" && blocks[i]!.depth < depth) {
      out.unshift(i);
      depth = blocks[i]!.depth;
    }
  }
  return out;
}

/** Short plain label for a block: no markdown, no [[ ]], max ~40 chars; "" for an empty block. */
export function blockLabel(text: string): string {
  const plain = text
    .replace(/^\[[ xX]\]\s+/, "")
    .replace(
      /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g,
      (_match, title: string, alias?: string) => alias ?? title,
    )
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[*_`#]/g, "")
    .trim();
  return plain.length > 40 ? `${plain.slice(0, 38).trimEnd()}…` : plain;
}

/** Folder chain of a note path: "A/B/x.md" → ["A", "A/B"]. */
export function folderChain(path: string): string[] {
  const parts = path.split("/").slice(0, -1);
  return parts.map((_, i) => parts.slice(0, i + 1).join("/"));
}

/** Stable node ids used by the DOM (data-node) for highlight and zoom continuity. */
export const nodeId = {
  note: (path: string) => `note:${path}`,
  dir: (path: string) => `dir:${path}`,
  block: (address: string) => `blk:${address}`,
};

/** Blocks exactly as the editor sees them (frontmatter excluded), so addresses match the URL. */
export const noteBlocks = (body: string) => parseBlocks(splitFrontmatter(body).content);

const WIKI_RE = /\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|[^\]]+)?\]\]/g;

function extractWikiLinks(text: string): string[] {
  const titles = new Set<string>();
  for (const match of text.matchAll(WIKI_RE)) {
    const title = match[1]!.trim();
    if (title) titles.add(title);
  }
  return [...titles];
}

/** Address of the first block that links to `title` (backlink arrival); null if only a property cites it. */
export function citingAddress(body: string, title: string): string | null {
  const blocks = noteBlocks(body);
  const addresses = addressMap(blocks);
  const needle = title.toLowerCase();
  const index = blocks.findIndex(
    (block, i) =>
      addresses[i] && extractWikiLinks(block.text).some((link) => link.toLowerCase() === needle),
  );
  return index < 0 ? null : (addresses[index] ?? null);
}

/** Lines of `body` that cite `title`, cleaned of list markers (Alek Notes' backlink context). */
export const citingLines = (body: string, title: string) =>
  body
    .split("\n")
    .filter((line) =>
      extractWikiLinks(line).some((link) => link.toLowerCase() === title.toLowerCase()),
    )
    .map((line) =>
      line
        .replace(/^\s*(?:[-*+]|\d+[.)])\s+/, "")
        .replace(/"(\[\[[^\]]+\]\])"/g, "$1")
        .trim(),
    );
