// What every Notes page reads: the server, the vault index, the Paperi and the write commands.
// Alek Notes passed `notes` and the actions down as props; one context keeps the ports close.
import type { EnvironmentId, Papero } from "@t3tools/contracts";
import { createContext, use } from "react";

import type { NoteActions } from "../data/notesData.ts";
import type { Supertag } from "../lib/records.ts";
import type { TypeColors } from "../lib/typeColors.ts";
import type { Vault } from "../lib/vault.ts";

export interface NotesContextValue {
  readonly environmentId: EnvironmentId;
  readonly vault: Vault;
  readonly paperi: readonly Papero[];
  readonly actions: NoteActions;
  readonly typeColors: TypeColors;
  /** Colour of a whole supertag (null = built-in), stored in Tipi.md. */
  readonly setTypeColor: (type: Supertag, color: string | null) => void;
  /** The scrolling page, where arrival scrolls and highlights. */
  readonly scroller: HTMLElement | null;
}

export const NotesContext = createContext<NotesContextValue | null>(null);

export function useNotes(): NotesContextValue {
  const value = use(NotesContext);
  if (value === null) throw new Error("useNotes outside the Notes page");
  return value;
}
