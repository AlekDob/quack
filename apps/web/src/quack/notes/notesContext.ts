import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { NoteSummary } from "@t3tools/contracts/quack/notes";
import { createContext, useContext } from "react";

import type { NotesActions } from "./notesData";

/** What every Notes view shares: the vault list, its writes and whether it runs in the WebView. */
export interface NotesContextValue {
  readonly environmentId: EnvironmentId;
  readonly notes: ReadonlyArray<NoteSummary>;
  readonly actions: NotesActions;
  readonly embed: boolean;
}

export const NotesContext = createContext<NotesContextValue | null>(null);

export function useNotesContext(): NotesContextValue {
  const value = useContext(NotesContext);
  if (value === null) throw new Error("useNotesContext outside the Notes page");
  return value;
}
