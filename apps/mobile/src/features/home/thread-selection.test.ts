import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { EnvironmentId, RunId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import { describe, expect, it } from "vite-plus/test";

import { makeThreadShellFixture } from "../../test-fixtures";
import {
  allThreadsSelected,
  planThreadBulkAction,
  selectedThreads,
  syncThreadSelection,
  threadAllowsBulkAction,
  threadSelectionKey,
  toggleAllThreads,
  toggleThreadSelection,
  type ThreadSelection,
} from "./thread-selection";

const COMPLETED_RUN = {
  runId: RunId.make("run"),
  status: "completed" as const,
  requestedAt: "2026-06-01T00:00:00.000Z",
  startedAt: "2026-06-01T00:00:00.000Z",
  completedAt: "2026-06-01T00:10:00.000Z",
  assistantMessageId: null,
};
const RUNNING = {
  status: "running" as const,
  activeRunId: RunId.make("run"),
  providerInstanceId: ProviderInstanceId.make("codex"),
  providerName: "Codex",
  lastError: null,
  updatedAt: "2026-06-01T00:00:00.000Z",
};

const thread = (id: string, environment = "a", overrides: Partial<EnvironmentThreadShell> = {}) =>
  makeThreadShellFixture({
    id: ThreadId.make(id),
    environmentId: EnvironmentId.make(environment),
    ...overrides,
  });

const one = thread("one");
const two = thread("two", "b");
const three = thread("three");
const selection = (
  keys: ReadonlyArray<EnvironmentThreadShell>,
  visible = [one, two, three],
): ThreadSelection => ({ keys: new Set(keys.map(threadSelectionKey)), visible });

describe("thread selection", () => {
  it("toggles a row on and off", () => {
    const selected = toggleThreadSelection(selection([]), threadSelectionKey(two));
    expect(selectedThreads(selected)).toEqual([two]);
    expect(selectedThreads(toggleThreadSelection(selected, threadSelectionKey(two)))).toEqual([]);
  });

  it("selects all rows, then deselects all once every row is selected", () => {
    const all = toggleAllThreads(selection([one]));
    expect(allThreadsSelected(all)).toBe(true);
    expect(selectedThreads(all)).toEqual([one, two, three]);
    expect(selectedThreads(toggleAllThreads(all))).toEqual([]);
    expect(allThreadsSelected(selection([], []))).toBe(false);
  });

  it("drops threads that leave the list and keeps the set when none did", () => {
    const current = selection([one, two]);
    const synced = syncThreadSelection(current, [one, three]);
    expect(selectedThreads(synced)).toEqual([one]);
    expect(syncThreadSelection(current, [three, two, one]).keys).toBe(current.keys);
  });

  it("gates each action like the row does", () => {
    const working = thread("working", "a", { runtime: RUNNING, latestRun: COMPLETED_RUN });
    const finished = thread("finished", "a", { latestRun: COMPLETED_RUN });
    expect(threadAllowsBulkAction(finished, "delete", false)).toBe(false);
    expect(threadAllowsBulkAction(finished, "read", true)).toBe(true);
    expect(threadAllowsBulkAction(finished, "unread", true)).toBe(true);
    expect(threadAllowsBulkAction(one, "unread", true)).toBe(false);
    expect(threadAllowsBulkAction(working, "archive", true)).toBe(false);
    expect(threadAllowsBulkAction(working, "delete", true)).toBe(true);
  });

  it("plans an action across environments and counts the skipped threads", () => {
    const plan = planThreadBulkAction([one, two, three], (row) => row.environmentId === "a");
    expect(plan.targets).toEqual([one, three]);
    expect(plan.skipped).toBe(1);
  });
});
