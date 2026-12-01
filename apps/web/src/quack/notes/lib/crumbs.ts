// Adapted from Alek Notes, src/lib/crumbs.ts
import type { Block } from "./blocks.ts";
import { blockType } from "./nodeType.ts";
import type { Supertag } from "./records.ts";
import { folderTarget, noteTarget, type NotesSearch } from "./routes.ts";
import { addressMap, blockAncestors, blockLabel, folderChain, nodeId } from "./spatial.ts";

export interface Crumb {
  /** null = the vault root, named by the page in the reader's language. */
  readonly label: string | null;
  readonly to: NotesSearch;
  /** data-node id of the next step down: highlighted when you zoom out to this crumb. */
  readonly childId: string;
  /** Node crumbs (note, block) carry their supertag dot; folders are containers: undefined, no dot. */
  readonly type?: Supertag | null;
}

const last = (dir: string) => dir.split("/").pop() ?? dir;

/** Every container above `dir` (vault root included); each one highlights the step toward `dir`. */
export function folderCrumbs(dir: string): Crumb[] {
  const chain = ["", ...(dir ? folderChain(`${dir}/x`) : [])];
  return chain.slice(0, -1).map((step, i) => ({
    label: step ? last(step) : null,
    to: folderTarget(step),
    childId: nodeId.dir(chain[i + 1]!),
  }));
}

/** Containers above a note: its folders, ending with the folder that holds it. */
export function noteCrumbs(path: string): Crumb[] {
  const dir = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
  return [
    ...folderCrumbs(dir),
    { label: dir ? last(dir) : null, to: folderTarget(dir), childId: nodeId.note(path) },
  ];
}

/** Zoomed block: folders, then the note, then every ancestor block (never link/backlink parents). */
export function blockCrumbs(
  path: string,
  title: string,
  blocks: readonly Block[],
  root: number,
  noteType: Supertag | null = null,
): Crumb[] {
  const addresses = addressMap(blocks);
  const chain = [...blockAncestors(blocks, root), root];
  const step = (k: number) => nodeId.block(addresses[chain[k]!] ?? "");
  const note: Crumb = { label: title, to: noteTarget(path), childId: step(0), type: noteType };
  const blocksUp = chain.slice(0, -1).map((index, k) => ({
    label: blockLabel(blocks[index]!.text),
    to: noteTarget(path, addresses[index] ?? ""),
    childId: step(k + 1),
    type: blockType(blocks[index]!.text),
  }));
  return [...noteCrumbs(path), note, ...blocksUp];
}
