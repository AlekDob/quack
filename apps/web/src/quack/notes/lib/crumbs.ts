// Ported from Alek Notes (src/lib/crumbs.ts): the real path above a node, folders › note › blocks.
// Quack has no folder pages, so folders are plain labels; the note and its blocks are links.
import type { Block } from "./blocks";
import { blockType, type Supertag } from "./nodeType";
import { noteSearch, type NotesSearch } from "./notesSearch";
import { addressMap, blockAncestors, blockLabel, nodeId } from "./spatial";

export interface Crumb {
  readonly key: string;
  readonly label: string;
  /** Where the crumb leads; null for a folder. */
  readonly search: NotesSearch | null;
  /** data-node id of the next step down: highlighted when you zoom out to this crumb. */
  readonly childId: string;
  /** Nodes carry their supertag dot; folders are containers and have none (undefined). */
  readonly type?: Supertag | null;
}

/** The folders that hold a note: "A/B/x.md" → A, B. */
export function folderCrumbs(path: string): Crumb[] {
  const parts = path.split("/").slice(0, -1);
  return parts.map((label, i) => ({
    key: `dir:${parts.slice(0, i + 1).join("/")}`,
    label,
    search: null,
    childId: "",
  }));
}

interface BlockPlace {
  readonly path: string;
  readonly title: string;
  readonly noteType: Supertag | null;
  readonly blocks: readonly Block[];
  readonly root: number;
  readonly embed: boolean;
  /** Label of a block without text. */
  readonly emptyLabel: string;
}

/** A zoomed block: folders, then the note, then every ancestor block (never link parents). */
export function blockCrumbs(place: BlockPlace): Crumb[] {
  const { path, blocks, embed } = place;
  const addresses = addressMap(blocks);
  const chain = [...blockAncestors(blocks, place.root), place.root];
  const step = (k: number) => nodeId.block(addresses[chain[k] ?? -1] ?? "");
  const note: Crumb = {
    key: nodeId.note(path),
    label: place.title,
    search: noteSearch(path, undefined, embed),
    childId: step(0),
    type: place.noteType,
  };
  const ancestors = chain.slice(0, -1).map((index, k): Crumb => {
    const text = blocks[index]?.text ?? "";
    const address = addresses[index] ?? "";
    return {
      key: nodeId.block(address),
      label: blockLabel(text, place.emptyLabel),
      search: noteSearch(path, address, embed),
      childId: step(k + 1),
      type: blockType(text),
    };
  });
  return [...folderCrumbs(path), note, ...ancestors];
}
