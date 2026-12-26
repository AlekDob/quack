import { threadKey } from "@t3tools/client-runtime/state/entities";
import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { describe, expect, it } from "vite-plus/test";

import {
  delegatedDescendants,
  delegatedThreadKey,
  indexDelegatedChildren,
  indexSidebarDelegatedChildren,
} from "./delegatedGroups";

const MAC = EnvironmentId.make("mac");
const VPS = EnvironmentId.make("vps");
const LINEAGE = {
  parentThreadId: null,
  relationshipToParent: null,
  rootThreadId: ThreadId.make("root"),
};

function thread(
  environmentId: EnvironmentId,
  id: string,
  options: {
    parent?: { environmentId: EnvironmentId; threadId: string };
    createdAt?: string;
    archivedAt?: string | null;
    subagent?: boolean;
  } = {},
) {
  return {
    environmentId,
    id: ThreadId.make(id),
    createdAt: options.createdAt ?? "2026-11-01T00:00:00.000Z",
    archivedAt: options.archivedAt ?? null,
    lineage: options.subagent
      ? {
          ...LINEAGE,
          parentThreadId: ThreadId.make("x"),
          relationshipToParent: "subagent" as const,
        }
      : LINEAGE,
    delegatedFrom:
      options.parent === undefined
        ? null
        : { ...options.parent, threadId: ThreadId.make(options.parent.threadId), title: "Parent" },
  } as const;
}

// What the client-runtime atom holds: tasks whose parent is listed and unarchived.
const underParent = (threads: ReadonlyArray<ReturnType<typeof thread>>) =>
  new Set(
    threads.map((entry) => threadKey({ environmentId: entry.environmentId, threadId: entry.id })),
  );

const ids = (threads: ReadonlyArray<{ id: string }>) => threads.map((entry) => entry.id);

describe("indexSidebarDelegatedChildren", () => {
  const parent = thread(MAC, "parent");
  const older = thread(VPS, "older", {
    parent: { environmentId: MAC, threadId: "parent" },
    createdAt: "2026-11-02T00:00:00.000Z",
  });
  const newer = thread(VPS, "newer", {
    parent: { environmentId: MAC, threadId: "parent" },
    createdAt: "2026-11-03T00:00:00.000Z",
  });

  it("nests cross-environment children under a listed parent, newest first", () => {
    const index = indexSidebarDelegatedChildren(
      [parent, older, newer],
      underParent([older, newer]),
    );
    expect(ids(delegatedDescendants(index, delegatedThreadKey(parent)))).toEqual([
      "newer",
      "older",
    ]);
  });

  it("leaves a child whose parent is not listed as its own row", () => {
    const orphan = thread(VPS, "orphan", { parent: { environmentId: MAC, threadId: "gone" } });
    const index = indexSidebarDelegatedChildren([orphan], new Set());
    expect(index.size).toBe(0);
  });

  it("skips archived children and local subagents", () => {
    const archived = thread(VPS, "archived", {
      parent: { environmentId: MAC, threadId: "parent" },
      archivedAt: "2026-11-04T00:00:00.000Z",
    });
    const subagent = thread(VPS, "subagent", {
      parent: { environmentId: MAC, threadId: "parent" },
      subagent: true,
    });
    const index = indexSidebarDelegatedChildren(
      [parent, archived, subagent],
      underParent([archived, subagent]),
    );
    expect(delegatedDescendants(index, delegatedThreadKey(parent))).toEqual([]);
  });

  it("flattens grandchildren under the root, after their own parent", () => {
    const grandchild = thread(MAC, "grandchild", {
      parent: { environmentId: VPS, threadId: "older" },
    });
    const index = indexSidebarDelegatedChildren(
      [parent, older, newer, grandchild],
      underParent([older, newer, grandchild]),
    );
    expect(ids(delegatedDescendants(index, delegatedThreadKey(parent)))).toEqual([
      "newer",
      "older",
      "grandchild",
    ]);
  });
});

describe("cascade selection", () => {
  it("selects every unarchived descendant across environments and survives cycles", () => {
    const a = thread(MAC, "a", { parent: { environmentId: VPS, threadId: "c" } });
    const b = thread(VPS, "b", { parent: { environmentId: MAC, threadId: "a" } });
    const c = thread(MAC, "c", { parent: { environmentId: VPS, threadId: "b" } });
    const done = thread(VPS, "done", {
      parent: { environmentId: MAC, threadId: "a" },
      archivedAt: "2026-11-04T00:00:00.000Z",
    });
    const index = indexDelegatedChildren([a, b, c, done], (entry) => entry.archivedAt === null);
    expect(ids(delegatedDescendants(index, delegatedThreadKey(a)))).toEqual(["b", "c"]);
  });

  it("selects only the children of the given parent", () => {
    const mine = thread(VPS, "mine", { parent: { environmentId: MAC, threadId: "p" } });
    const sameIdOtherEnv = thread(VPS, "other", { parent: { environmentId: VPS, threadId: "p" } });
    const index = indexDelegatedChildren([mine, sameIdOtherEnv], () => true);
    expect(ids(delegatedDescendants(index, delegatedThreadKey(thread(MAC, "p"))))).toEqual([
      "mine",
    ]);
  });
});
