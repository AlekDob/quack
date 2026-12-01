// Notes over Quack's live subscriptions: the vault index (no bodies), one subscription per open
// note, and the write commands. The server re-sends what changed after every write, so there is
// no local copy or offline queue (Alek Notes' IndexedDB and outbox are gone).
import type { EnvironmentId, QuackNote } from "@t3tools/contracts";
import { useMessages } from "gt-react";

import { useEnvironmentQuery } from "~/state/query";
import { useAtomCommand } from "~/state/use-atom-command";
import { quackEnvironment } from "../../state";
import { buildVault, type Vault } from "../lib/vault.ts";

export function useVaultIndex(environmentId: EnvironmentId) {
  const query = useEnvironmentQuery(
    quackEnvironment.notesIndex({ environmentId, input: {} }),
    useMessages(),
  );
  const vault: Vault | null = query.data === null ? null : buildVault(query.data);
  return { vault, error: query.error };
}

/** One note's body, live. `undefined` while it loads, `null` when there is no such note. */
export function useNoteSource(
  environmentId: EnvironmentId,
  path: string | null,
): QuackNote | null | undefined {
  const query = useEnvironmentQuery(
    path === null ? null : quackEnvironment.note({ environmentId, input: { path } }),
    useMessages(),
  );
  return query.data === null ? undefined : query.data.note;
}

export interface NoteActions {
  /** Saves a body; the stored note (the server may rewrite #task blocks), null on failure. */
  readonly save: (path: string, body: string) => Promise<QuackNote | null>;
  readonly remove: (path: string) => Promise<boolean>;
  /** Moves or renames; [[links]] to the old title follow on the server. */
  readonly move: (from: string, to: string) => Promise<boolean>;
}

export function useNoteActions(environmentId: EnvironmentId): NoteActions {
  // Autosave shows its own status line, like Alek Notes; no toast on every keystroke batch.
  const write = useAtomCommand(quackEnvironment.writeNote, { reportFailure: false });
  const removeNote = useAtomCommand(quackEnvironment.removeNote);
  const moveNote = useAtomCommand(quackEnvironment.moveNote);
  return {
    save: async (path, body) => {
      const result = await write({ environmentId, input: { path, body } });
      return result._tag === "Success" ? result.value : null;
    },
    remove: async (path) =>
      (await removeNote({ environmentId, input: { path } }))._tag === "Success",
    move: async (from, to) =>
      (await moveNote({ environmentId, input: { from, to } }))._tag === "Success",
  };
}
