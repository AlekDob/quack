import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { CheckpointRef, EnvironmentId, RunId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import { render } from "../../../test/render";
import { useDiffPanelStore } from "../../diffPanelStore";
import { useRightPanelStore } from "../../rightPanelStore";
import type { TurnDiffSummary } from "../../types";
import { SessionChangesBar } from "./SessionChangesBar";

const threadRef = scopeThreadRef("env" as EnvironmentId, "thread" as ThreadId);

function turn(runId: string, count: number, files: TurnDiffSummary["files"]): TurnDiffSummary {
  return {
    runId: runId as RunId,
    checkpointTurnCount: count,
    checkpointRef: "ref" as CheckpointRef,
    status: "ready",
    files,
    assistantMessageId: null,
    completedAt: "2026-12-07T00:00:00.000Z",
  };
}

const summaries = [
  turn("run-1", 1, [{ path: "a.ts", kind: "modified", additions: 2, deletions: 1 }]),
  turn("run-2", 2, [{ path: "docs/NOTES.md", kind: "modified", additions: 3, deletions: 0 }]),
];

afterEach(() => vi.restoreAllMocks());

it("opens the whole-session diff", async () => {
  const open = vi.spyOn(useRightPanelStore.getState(), "open");
  const selectSession = vi.spyOn(useDiffPanelStore.getState(), "selectSession");
  await using screen = await render(
    <SessionChangesBar threadRef={threadRef} summaries={summaries} />,
    { router: false },
  );
  await screen.getByRole("button", { name: /2 files/ }).click();
  expect(selectSession).toHaveBeenCalledWith(threadRef, "run-2");
  expect(open).toHaveBeenCalledWith(threadRef, "diff");
});

it("lists Markdown files and opens one in the file pane", async () => {
  const openFile = vi.spyOn(useRightPanelStore.getState(), "openFile");
  await using screen = await render(
    <SessionChangesBar threadRef={threadRef} summaries={summaries} />,
    { router: false },
  );
  await screen.getByRole("button", { name: "1 .md" }).click();
  await page.getByRole("button", { name: "docs/NOTES.md" }).click();
  expect(openFile).toHaveBeenCalledWith(threadRef, "docs/NOTES.md");
});

it("renders nothing without changes", async () => {
  await using screen = await render(<SessionChangesBar threadRef={threadRef} summaries={[]} />, {
    router: false,
  });
  await expect.element(screen.getByRole("button")).not.toBeInTheDocument();
});
