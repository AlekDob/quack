// Who reads a note: frontmatter `agenti` (every agent, none, or some Paperi) and whose memory it
// is (a Papero's folder `Paperi/<Name>/`). The server enforces it; this is what the page shows.
import type { Papero, QuackNoteAgents } from "@t3tools/contracts";
import { dailyNoteDay, notePaperoName, type NoteReaders } from "@t3tools/shared/quackNotes";

import { safeFileName } from "./records.ts";

export type ReadersMode = "all" | "some" | "none";

type PaperoRef = Pick<Papero, "id" | "name">;

export const readersMode = (readers: QuackNoteAgents): ReadersMode =>
  readers === "tutti" ? "all" : readers === "nessuno" ? "none" : "some";

/**
 * The `agenti` a mode writes. "Some" keeps the picked Paperi; with none picked yet it writes
 * `nessuno`, so the note never stays open to every agent while the person is still choosing.
 */
export function readersForMode(mode: ReadersMode, current: QuackNoteAgents): NoteReaders {
  if (mode === "all") return "tutti";
  if (mode === "none") return "nessuno";
  return Array.isArray(current) && current.length > 0 ? current : "nessuno";
}

/** Adds or removes one Papero; the last one removed leaves the note to nobody. */
export function toggleReader(current: QuackNoteAgents, paperoId: string): NoteReaders {
  const picked = Array.isArray(current) ? current : [];
  const next = picked.includes(paperoId)
    ? picked.filter((id) => id !== paperoId)
    : [...picked, paperoId];
  return next.length > 0 ? next : "nessuno";
}

/** The Papero whose memory folder holds the note, or null when the person wrote it. */
export function noteOwner<P extends PaperoRef>(path: string, paperi: readonly P[]): P | null {
  const folder = notePaperoName(path);
  if (folder === null) return null;
  return paperi.find((papero) => safeFileName(papero.name, "") === folder) ?? null;
}

export type Visibility =
  | { readonly kind: "all" }
  | { readonly kind: "none" }
  | { readonly kind: "paperi"; readonly names: readonly string[] };

/** The search badge: every agent, only you, or the names of the Paperi that read it. */
export function visibilityOf(readers: QuackNoteAgents, paperi: readonly PaperoRef[]): Visibility {
  if (readers === "tutti") return { kind: "all" };
  if (readers === "nessuno") return { kind: "none" };
  const names = readers.map((id) => paperi.find((papero) => papero.id === id)?.name ?? id);
  return names.length > 0 ? { kind: "paperi", names } : { kind: "none" };
}

/** A note a Papero reads as its memory: its own folder, or `agenti` naming it. */
export const isPaperoMemory = (
  note: { readonly path: string; readonly agents: QuackNoteAgents },
  papero: PaperoRef,
) =>
  notePaperoName(note.path) === safeFileName(papero.name, "") ||
  (Array.isArray(note.agents) && note.agents.includes(papero.id));

export type GraphGroup =
  | { readonly kind: "journal" | "note" | "private" }
  | { readonly kind: "papero"; readonly papero: PaperoRef };

/** The graph's colour group: journal, private, a Papero's memory, or a normal note. */
export function graphGroup(
  note: { readonly path: string; readonly agents: QuackNoteAgents },
  paperi: readonly PaperoRef[],
): GraphGroup {
  if (dailyNoteDay(note.path) !== null) return { kind: "journal" };
  const owner = noteOwner(note.path, paperi);
  if (owner) return { kind: "papero", papero: owner };
  if (note.agents === "nessuno") return { kind: "private" };
  const agents = note.agents;
  const reader = Array.isArray(agents)
    ? paperi.find((papero) => agents.includes(papero.id))
    : undefined;
  return reader ? { kind: "papero", papero: reader } : { kind: "note" };
}
