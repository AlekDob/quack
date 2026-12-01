// The vault as the pages read it: the server's index (no bodies) with titles and lookups.
import type { QuackNoteMeta } from "@t3tools/contracts";
import { noteTitleFromPath } from "@t3tools/shared/quackNotes";

import { asSupertag, type Supertag } from "./records.ts";

export interface VaultNote extends QuackNoteMeta {
  readonly title: string;
  /** First folder segment ("" at the root), as Alek Notes' Note.folder. */
  readonly folder: string;
  readonly supertag: Supertag | null;
}

export interface Vault {
  readonly notes: readonly VaultNote[];
  readonly byPath: ReadonlyMap<string, VaultNote>;
  /** Lower-case title → the first note with it. */
  readonly byTitle: ReadonlyMap<string, VaultNote>;
}

const toVaultNote = (meta: QuackNoteMeta): VaultNote => ({
  ...meta,
  title: noteTitleFromPath(meta.path),
  folder: meta.path.includes("/") ? meta.path.split("/")[0]! : "",
  supertag: asSupertag(meta.type),
});

/** A note the index does not list yet (just created): what its path alone says. */
export const pendingNote = (path: string, updatedAt: number) =>
  toVaultNote({ path, updatedAt, type: null, topics: [], agents: "tutti" });

export function buildVault(index: ReadonlyMap<string, QuackNoteMeta>): Vault {
  const notes = [...index.values()].map(toVaultNote);
  const byTitle = new Map<string, VaultNote>();
  for (const note of notes) {
    const key = note.title.toLowerCase();
    if (!byTitle.has(key)) byTitle.set(key, note);
  }
  return { notes, byPath: new Map(notes.map((note) => [note.path, note])), byTitle };
}

export const findNoteByTitle = (vault: Vault, title: string) =>
  vault.byTitle.get(title.trim().toLowerCase());

/** Notes whose [[links]] point at `target` (Alek Notes' getBacklinks), newest first. */
export function backlinksOf(vault: Vault, target: VaultNote): VaultNote[] {
  const title = target.title.toLowerCase();
  return vault.notes
    .filter(
      (note) =>
        note.path !== target.path &&
        (note.links ?? []).some((link) => link.toLowerCase() === title),
    )
    .toSorted((a, b) => b.updatedAt - a.updatedAt);
}

/** Nodes and [[link]] edges of the whole vault (Alek Notes' buildGraph). */
export function buildGraph(vault: Vault) {
  const edges: { from: string; to: string }[] = [];
  const seen = new Set<string>();
  for (const note of vault.notes) {
    for (const link of note.links ?? []) {
      const target = findNoteByTitle(vault, link);
      const key = `${note.path}->${target?.path}`;
      if (!target || seen.has(key)) continue;
      seen.add(key);
      edges.push({ from: note.path, to: target.path });
    }
  }
  return { nodes: vault.notes.map((note) => ({ id: note.path })), edges };
}
