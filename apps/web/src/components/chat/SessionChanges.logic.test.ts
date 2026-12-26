import type { CheckpointRef, CheckpointScopeId, RunId } from "@t3tools/contracts/baseSchemas";
import { expect, it } from "vite-plus/test";

import type { TurnDiffSummary } from "../../types";
import { summarizeSessionChanges } from "./SessionChanges.logic";

function turn(
  files: TurnDiffSummary["files"],
  repositories?: TurnDiffSummary["repositories"],
): TurnDiffSummary {
  return {
    runId: "run" as RunId,
    checkpointTurnCount: 1,
    checkpointRef: "ref" as CheckpointRef,
    status: "ready",
    files,
    ...(repositories ? { repositories } : {}),
    assistantMessageId: null,
    completedAt: "2026-12-07T00:00:00.000Z",
  };
}

const file = (path: string, additions = 1, deletions = 0) => ({
  path,
  kind: "modified",
  additions,
  deletions,
});

it("counts each file once across turns and lists markdown files", () => {
  const summary = summarizeSessionChanges([
    turn([file("src/a.ts", 3, 1), file("docs/Guide.md", 10)]),
    turn([file("src/a.ts", 2, 2), file("README.MD", 1)]),
  ]);
  expect(summary).toEqual({
    fileCount: 3,
    additions: 16,
    deletions: 3,
    markdownPaths: ["README.MD", "docs/Guide.md"],
  });
});

it("names a tracked repository's files from the thread's folder", () => {
  const summary = summarizeSessionChanges([
    turn(
      [],
      [
        {
          scopeId: "scope" as CheckpointScopeId,
          name: "lib",
          repositoryPath: "/work/packages/lib",
          cwd: "/work/packages/lib",
          relativePath: "packages/lib",
          files: [file("notes.md")],
          baselineMissing: false,
        },
      ],
    ),
  ]);
  expect(summary.markdownPaths).toEqual(["packages/lib/notes.md"]);
});

it("reports nothing for a session without changes", () => {
  expect(summarizeSessionChanges([])).toEqual({
    fileCount: 0,
    additions: 0,
    deletions: 0,
    markdownPaths: [],
  });
});
