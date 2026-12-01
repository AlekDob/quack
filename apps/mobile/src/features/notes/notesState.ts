// Quack: Notes data on mobile, from the same Quack server web picks.
import { StackActions, useNavigation } from "@react-navigation/native";
import { useState } from "react";
import { createQuackEnvironmentAtoms } from "@t3tools/client-runtime/state/quack";
import type { EnvironmentId, QuackNoteMeta } from "@t3tools/contracts";
import { noteTitleFromPath } from "@t3tools/shared/quackNotes";

import { connectionAtomRuntime } from "../../connection/runtime";
import { useServerConfigs } from "../../state/entities";
import { useEnvironmentQuery } from "../../state/query";
import { useAtomCommand } from "../../state/use-atom-command";

export const quackEnvironment = createQuackEnvironmentAtoms(connectionAtomRuntime);

/**
 * Notes live on one Quack server shared by every device. Mobile has no "this computer", so the
 * first connected server that serves Quack wins (web prefers a remote one over its own).
 */
export function useQuackEnvironmentId(): EnvironmentId | null {
  const configs = useServerConfigs();
  return (
    [...configs.keys()].find(
      (id) => configs.get(id)?.environment.capabilities.quackPlanner === true,
    ) ?? null
  );
}

const NO_NOTES: ReadonlyMap<string, QuackNoteMeta> = new Map();

export function useNotesIndex(environmentId: EnvironmentId) {
  const query = useEnvironmentQuery(quackEnvironment.notesIndex({ environmentId, input: {} }));
  return { index: query.data ?? NO_NOTES, ready: query.data !== null, error: query.error };
}

export function useNote(environmentId: EnvironmentId, path: string) {
  const query = useEnvironmentQuery(quackEnvironment.note({ environmentId, input: { path } }));
  return { note: query.data?.note ?? null, ready: query.data !== null, error: query.error };
}

/** Papero id to name, for the visibility badges and the "La leggono" chips. */
export function usePaperoNames(environmentId: EnvironmentId): ReadonlyMap<string, string> {
  const query = useEnvironmentQuery(quackEnvironment.paperi({ environmentId, input: {} }));
  return new Map((query.data?.paperi ?? []).map((papero) => [papero.id, papero.name]));
}

/** A [[title]] to its path, case-insensitive like Alek Notes; a new note's path when missing. */
export function resolveNoteTitle(index: ReadonlyMap<string, QuackNoteMeta>, title: string) {
  const wanted = title.trim().toLowerCase();
  for (const path of index.keys())
    if (noteTitleFromPath(path).toLowerCase() === wanted) return path;
  return `${title.trim()}.md`;
}

/** Pushes a note page, so Back returns to the list or the note it was opened from. */
export function useOpenNote(environmentId: EnvironmentId) {
  const navigation = useNavigation();
  return (path: string) => navigation.dispatch(StackActions.push("Note", { environmentId, path }));
}

/** What the server has, or the body this device just wrote until the server sends it back. */
export function useNoteBody(environmentId: EnvironmentId, path: string) {
  const { note, ready } = useNote(environmentId, path);
  const write = useAtomCommand(quackEnvironment.writeNote);
  const [draft, setDraft] = useState<string | null>(null);
  if (draft !== null && note?.body === draft) setDraft(null);
  const save = async (body: string) => {
    setDraft(body);
    const result = await write({ environmentId, input: { path, body } });
    if (result._tag === "Failure") setDraft(null);
  };
  return { body: draft ?? note?.body ?? "", ready, save };
}
