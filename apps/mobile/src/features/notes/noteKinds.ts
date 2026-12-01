import type { QuackNoteAgents } from "@t3tools/contracts";
import { dailyNoteDay, notePaperoName } from "@t3tools/shared/quackNotes";
import { msg } from "gt-react-native";

import type { MessageResolver } from "../../i18n/messages";

/** What a note is, for the graph colours and the legend. */
export type NoteKind = "daily" | "note" | "papero" | "private";

export function noteKind(path: string, agents: QuackNoteAgents): NoteKind {
  if (dailyNoteDay(path) !== null) return "daily";
  if (notePaperoName(path) !== null) return "papero";
  return agents === "nessuno" ? "private" : "note";
}

// Alek Notes' palette: each reaches 3:1 on white, so a dot stays visible.
export const NOTE_KIND_COLORS: Readonly<Record<NoteKind, string>> = {
  daily: "#d97706",
  note: "#0284c7",
  papero: "#059669",
  private: "#475569",
};

export const NOTE_KIND_LABELS: Readonly<Record<NoteKind, string>> = {
  daily: msg("Journal", { $context: "kind of note, a daily journal page" }),
  note: msg("Note", { $context: "kind of note, a plain note" }),
  papero: msg("Papero memory", { $context: "kind of note, written by an agent called Papero" }),
  private: msg("Only you", { $context: "kind of note, hidden from every agent" }),
};

/** Who reads the note, as its badge says it. */
export function readersLabel(
  agents: QuackNoteAgents,
  paperi: ReadonlyMap<string, string>,
  resolve: MessageResolver,
): string {
  if (agents === "tutti") return resolve(msg("All agents"));
  if (agents === "nessuno") return resolve(NOTE_KIND_LABELS.private);
  return agents.map((id) => paperi.get(id) ?? id).join(", ");
}
