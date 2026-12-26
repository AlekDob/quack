import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { part, plural, T, useGT } from "gt-react";
import { FileTextIcon, GitCompareIcon } from "lucide-react";

import { useDiffPanelStore } from "../../diffPanelStore";
import { useRightPanelStore } from "../../rightPanelStore";
import type { TurnDiffSummary } from "../../types";
import { Button } from "../ui/button";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";
import { DiffStatLabel } from "./DiffStatLabel";
import { summarizeSessionChanges } from "./SessionChanges.logic";

/** What this thread changed so far, above the composer: opens the whole-session diff or a Markdown file. */
export function SessionChangesBar(props: {
  readonly threadRef: ScopedThreadRef | null;
  readonly summaries: ReadonlyArray<TurnDiffSummary>;
}) {
  const gt = useGT();
  const { threadRef, summaries } = props;
  const changes = summarizeSessionChanges(summaries);
  if (threadRef === null || changes.fileCount === 0) return null;
  const count = changes.fileCount;

  const openSessionDiff = () => {
    const latest = summaries.toSorted((a, b) => b.checkpointTurnCount - a.checkpointTurnCount)[0];
    if (!latest) return;
    useDiffPanelStore.getState().selectSession(threadRef, latest.runId);
    useRightPanelStore.getState().open(threadRef, "diff");
  };
  const openMarkdown = (path: string) => useRightPanelStore.getState().openFile(threadRef, path);

  return (
    <div className="mb-1.5 flex items-center gap-1 px-1 text-xs">
      <Button size="xs" variant="ghost-muted" onClick={openSessionDiff}>
        <GitCompareIcon />
        <span>
          {gt`${plural({ count }, { one: part`${{ count }} file`, other: part`${{ count }} files` })}`}
        </span>
        <DiffStatLabel
          layout="inline"
          additions={changes.additions}
          deletions={changes.deletions}
        />
      </Button>
      {changes.markdownPaths.length === 0 ? null : (
        <Popover>
          <PopoverTrigger render={<Button size="xs" variant="ghost-muted" />}>
            <FileTextIcon />
            <span>{gt`${{ markdownCount: changes.markdownPaths.length }} .md`}</span>
          </PopoverTrigger>
          <PopoverPopup side="top" align="start" padding="compact">
            <p className="mb-1 px-1 text-muted-foreground">
              <T>Markdown files changed in this session</T>
            </p>
            <ul className="flex max-h-64 flex-col overflow-auto">
              {changes.markdownPaths.map((path) => (
                <li key={path}>
                  <Button
                    size="xs"
                    variant="ghost-muted"
                    className="w-full justify-start font-mono"
                    onClick={() => openMarkdown(path)}
                  >
                    <span className="truncate">{path}</span>
                  </Button>
                </li>
              ))}
            </ul>
          </PopoverPopup>
        </Popover>
      )}
    </div>
  );
}
