// The vault Alek Notes kept behind useVault() and remote.ts, now Quack's live note atoms: the
// server re-sends the list after every write (an agent's too), so nothing refreshes by hand.
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { NoteSearchInput, NoteSummary } from "@t3tools/contracts/quack/notes";
import { useMessages } from "gt-react";

import { useEnvironmentQuery } from "~/state/query";
import { useAtomCommand } from "~/state/use-atom-command";
import { quackEnvironment } from "../state";

export function useNotesList(environmentId: EnvironmentId | null) {
  const query = useEnvironmentQuery(
    environmentId === null ? null : quackEnvironment.notes({ environmentId, input: {} }),
    useMessages(),
  );
  return { notes: query.data?.notes ?? null, error: query.error };
}

/** One note with its body; `undefined` while loading, `null` when it does not exist. */
export function useNote(environmentId: EnvironmentId | null, path: string | null) {
  const query = useEnvironmentQuery(
    environmentId === null || path === null
      ? null
      : quackEnvironment.note({ environmentId, input: { path } }),
    useMessages(),
  );
  return { note: query.isSuccess ? (query.data?.note ?? null) : undefined, error: query.error };
}

export const findByTitle = (notes: ReadonlyArray<NoteSummary>, title: string) => {
  const needle = title.trim().toLowerCase();
  return notes.find((note) => note.title.toLowerCase() === needle);
};

export type NotesActions = ReturnType<typeof useNotesActions>;

/** Writes resolve to the result value, or null when the server refused (the failure is toasted). */
export function useNotesActions(environmentId: EnvironmentId) {
  const create = useAtomCommand(quackEnvironment.createNote);
  const update = useAtomCommand(quackEnvironment.updateNote);
  const remove = useAtomCommand(quackEnvironment.deleteNote);
  const move = useAtomCommand(quackEnvironment.moveNote);
  const search = useAtomCommand(quackEnvironment.searchNotes, { reportFailure: false });
  const backlinks = useAtomCommand(quackEnvironment.noteBacklinks, { reportFailure: false });
  const value = <A>(result: { readonly _tag: string; readonly value?: A }) =>
    result._tag === "Success" ? (result.value ?? null) : null;
  return {
    create: (path: string, body?: string) =>
      create({ environmentId, input: { path, ...(body === undefined ? {} : { body }) } }).then(
        value,
      ),
    save: (path: string, body: string) =>
      update({ environmentId, input: { path, body } }).then(value),
    remove: (path: string) => remove({ environmentId, input: { path } }).then(value),
    move: (from: string, to: string) => move({ environmentId, input: { from, to } }).then(value),
    search: (input: NoteSearchInput) => search({ environmentId, input }).then(value),
    backlinks: (path: string) => backlinks({ environmentId, input: { path } }).then(value),
  };
}
