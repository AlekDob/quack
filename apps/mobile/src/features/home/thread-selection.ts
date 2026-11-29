import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";

import { scopedThreadKey } from "../../lib/scopedEntities";
import { threadCanArchive } from "./threadArchive";

/** Quack: the thread list's Mail-style Edit mode. `visible` is the list's rows, for Select All. */
export interface ThreadSelection {
  readonly keys: ReadonlySet<string>;
  readonly visible: ReadonlyArray<EnvironmentThreadShell>;
}

export type ThreadBulkAction = "read" | "unread" | "archive" | "delete";

export function threadSelectionKey(thread: EnvironmentThreadShell): string {
  return scopedThreadKey(thread.environmentId, thread.id);
}

export function toggleThreadSelection(selection: ThreadSelection, key: string): ThreadSelection {
  const keys = new Set(selection.keys);
  if (!keys.delete(key)) keys.add(key);
  return { ...selection, keys };
}

export function allThreadsSelected(selection: ThreadSelection): boolean {
  return (
    selection.visible.length > 0 &&
    selection.visible.every((thread) => selection.keys.has(threadSelectionKey(thread)))
  );
}

/** Select All, or Deselect All once every row is selected (Mail's single toggle). */
export function toggleAllThreads(selection: ThreadSelection): ThreadSelection {
  return {
    ...selection,
    keys: allThreadsSelected(selection)
      ? new Set()
      : new Set(selection.visible.map(threadSelectionKey)),
  };
}

/** Follows the list: threads that left it drop out of the selection. */
export function syncThreadSelection(
  selection: ThreadSelection,
  visible: ReadonlyArray<EnvironmentThreadShell>,
): ThreadSelection {
  const visibleKeys = new Set(visible.map(threadSelectionKey));
  const keys = new Set([...selection.keys].filter((key) => visibleKeys.has(key)));
  return { visible, keys: keys.size === selection.keys.size ? selection.keys : keys };
}

export function selectedThreads(selection: ThreadSelection): EnvironmentThreadShell[] {
  return selection.visible.filter((thread) => selection.keys.has(threadSelectionKey(thread)));
}

/** Same gates as the row's own swipe and menu actions. */
export function threadAllowsBulkAction(
  thread: EnvironmentThreadShell,
  action: ThreadBulkAction,
  canOperate: boolean,
): boolean {
  if (!canOperate) return false;
  if (action === "archive") return threadCanArchive(thread.runtime);
  if (action === "unread") {
    return thread.latestRun?.completedAt != null && threadCanArchive(thread.runtime);
  }
  return true;
}

export function planThreadBulkAction(
  threads: ReadonlyArray<EnvironmentThreadShell>,
  allows: (thread: EnvironmentThreadShell) => boolean,
): { readonly targets: EnvironmentThreadShell[]; readonly skipped: number } {
  const targets = threads.filter(allows);
  return { targets, skipped: threads.length - targets.length };
}
