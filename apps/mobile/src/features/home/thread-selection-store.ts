import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { Atom } from "effect/reactivity";

import { appAtomRegistry } from "../../state/atom-registry";
import {
  syncThreadSelection,
  toggleAllThreads,
  toggleThreadSelection,
  type ThreadSelection,
} from "./thread-selection";

/** Quack: `null` when the thread list is not in Edit mode. Rows read it through per-row selectors. */
export const threadSelectionAtom = Atom.make<ThreadSelection | null>(null).pipe(Atom.keepAlive);

function updateSelection(update: (selection: ThreadSelection) => ThreadSelection) {
  const selection = appAtomRegistry.get(threadSelectionAtom);
  if (selection !== null) appAtomRegistry.set(threadSelectionAtom, update(selection));
}

export function beginThreadSelection(key?: string) {
  appAtomRegistry.set(threadSelectionAtom, {
    keys: new Set(key === undefined ? [] : [key]),
    visible: appAtomRegistry.get(threadSelectionAtom)?.visible ?? [],
  });
}

export function endThreadSelection() {
  if (appAtomRegistry.get(threadSelectionAtom) !== null) {
    appAtomRegistry.set(threadSelectionAtom, null);
  }
}

export const toggleThreadSelected = (key: string) =>
  updateSelection((selection) => toggleThreadSelection(selection, key));
export const toggleAllThreadsSelected = () => updateSelection(toggleAllThreads);
export const syncThreadSelectionVisible = (visible: ReadonlyArray<EnvironmentThreadShell>) =>
  updateSelection((selection) => syncThreadSelection(selection, visible));

export const useThreadSelecting = () =>
  useAtomValue(threadSelectionAtom, (selection) => selection !== null);
export const useThreadSelected = (key: string) =>
  useAtomValue(threadSelectionAtom, (selection) => selection?.keys.has(key) === true);
export const useThreadSelectionCount = () =>
  useAtomValue(threadSelectionAtom, (selection) => selection?.keys.size ?? null);
