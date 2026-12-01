import type { QuackNoteAgents } from "@t3tools/contracts";

import { type Frontmatter, frontmatterList, parseFrontmatter, safeFileName } from "./noteText.ts";

/**
 * Who reads the vault: "alek" (the person, sees everything), "agent" (any other agent, acting for
 * Alek, which never sees `agenti: nessuno`), or one Papero.
 */
export type NoteReader = "alek" | "agent" | { readonly id: string; readonly name: string };

/** Frontmatter `agenti`: `tutti` when missing, `nessuno`, or a list of Papero ids. */
export function noteAgents(frontmatter: Frontmatter): QuackNoteAgents {
  const values = frontmatterList(frontmatter.lines, "agenti");
  const single = values.length === 1 ? values[0]!.toLowerCase() : undefined;
  if (values.length === 0 || single === "tutti") return "tutti";
  return single === "nessuno" ? "nessuno" : values;
}

/** Where a Papero keeps its own notes. */
export const paperoFolder = (name: string) => `Paperi/${safeFileName(name)}/`;

/** `bloccata: true`: written by Alek for a Papero, which may read it but never change it. */
export const isLocked = (frontmatter: Frontmatter) => frontmatter.props.bloccata === "true";

export function canRead(
  note: { readonly path: string; readonly body: string },
  reader: NoteReader,
) {
  if (reader === "alek") return true;
  const agents = noteAgents(parseFrontmatter(note.body));
  if (agents === "nessuno") return false;
  if (agents === "tutti" || reader === "agent") return true;
  return agents.includes(reader.id) || note.path.startsWith(paperoFolder(reader.name));
}

/** A Papero may change what it reads, except what Alek locked. */
export const canEdit = (
  note: { readonly path: string; readonly body: string },
  reader: NoteReader,
) =>
  canRead(note, reader) && (typeof reader === "string" || !isLocked(parseFrontmatter(note.body)));
