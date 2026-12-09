import { FolderGitIcon } from "lucide-react";

import { resolveWorktreeSeedLabel, type PreviousWorktreeSeed } from "./BranchToolbar.logic";
import { formatWorktreePathForDisplay } from "../worktreeCleanup";
import { MiddleTruncate } from "./ui/middle-truncate";

/** A worktree another thread of this project already uses: its branch, then its folder. */
export function WorktreeItemContent({ seed }: { seed: PreviousWorktreeSeed }) {
  return (
    <span className="flex min-w-0 items-start gap-1.5">
      <FolderGitIcon className="mt-1 size-3 shrink-0" />
      <span className="flex min-w-0 flex-col">
        <MiddleTruncate value={resolveWorktreeSeedLabel(seed)} />
        <span className="min-w-0 text-xs text-muted-foreground">
          <MiddleTruncate value={formatWorktreePathForDisplay(seed.worktreePath)} />
        </span>
      </span>
    </span>
  );
}
