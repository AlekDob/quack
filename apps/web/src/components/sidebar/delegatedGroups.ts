// Quack: delegated tasks (`delegatedFrom`) nest under their parent thread in the
// sidebar, and archiving or unarchiving a parent takes its delegated tasks along.
import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import { isShownUnderParent } from "@t3tools/client-runtime/state/threads";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import {
  isListedThreadLineage,
  type OrchestrationV2DelegatedFrom,
  type OrchestrationV2ThreadShell,
} from "@t3tools/contracts/orchestrationV2";

export interface DelegatedThread {
  readonly environmentId: EnvironmentId;
  readonly id: ThreadId;
  // MCP-launched threads store `null` at runtime, so both absent shapes count.
  readonly delegatedFrom?: OrchestrationV2DelegatedFrom | null | undefined;
}

export type DelegatedChildrenIndex<T> = ReadonlyMap<string, readonly T[]>;

export const delegatedThreadKey = (thread: Pick<DelegatedThread, "environmentId" | "id">) =>
  scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id));

/** One pass: parent key -> its delegated children, in `compare` order when given. */
export function indexDelegatedChildren<T extends DelegatedThread>(
  threads: readonly T[],
  include: (thread: T) => boolean,
  compare?: (a: T, b: T) => number,
): DelegatedChildrenIndex<T> {
  const index = new Map<string, T[]>();
  for (const thread of threads) {
    const from = thread.delegatedFrom;
    if (from == null || !include(thread)) continue;
    const key = scopedThreadKey(scopeThreadRef(from.environmentId, from.threadId));
    const siblings = index.get(key);
    if (siblings) siblings.push(thread);
    else index.set(key, [thread]);
  }
  if (compare) for (const siblings of index.values()) siblings.sort(compare);
  return index;
}

/** Every task delegated under `rootKey`, depth-first and flattened (a child, then its own tasks). */
export function delegatedDescendants<T extends DelegatedThread>(
  index: DelegatedChildrenIndex<T>,
  rootKey: string,
): T[] {
  const result: T[] = [];
  const seen = new Set([rootKey]);
  const visit = (parentKey: string) => {
    for (const child of index.get(parentKey) ?? []) {
      const key = delegatedThreadKey(child);
      if (seen.has(key)) continue;
      seen.add(key);
      result.push(child);
      visit(key);
    }
  };
  visit(rootKey);
  return result;
}

type SidebarDelegatedThread = DelegatedThread & {
  readonly createdAt: string;
  readonly archivedAt: string | null;
  readonly lineage: OrchestrationV2ThreadShell["lineage"];
};

/**
 * Children of sidebar rows: exactly the threads `delegatedUnderParent` keeps out
 * of the sections (parent listed and unarchived), newest first like siblings.
 */
export function indexSidebarDelegatedChildren<T extends SidebarDelegatedThread>(
  threads: readonly T[],
  delegatedUnderParent: ReadonlySet<string>,
): DelegatedChildrenIndex<T> {
  return indexDelegatedChildren(
    threads,
    (thread) =>
      thread.archivedAt === null &&
      isListedThreadLineage(thread.lineage) &&
      isShownUnderParent(
        { environmentId: thread.environmentId, threadId: thread.id },
        thread.lineage,
        delegatedUnderParent,
      ),
    (a, b) => b.createdAt.localeCompare(a.createdAt),
  );
}
