// Adapted from Up.computer (MIT), packages/tasks-web/src/planner/ui/BulkActions.tsx
import { useGT } from "gt-react";
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  CircleCheckIcon,
  MoreHorizontalIcon,
  XIcon,
} from "lucide-react";

import { Button } from "~/components/ui/button";
import { Menu, MenuItem, MenuPopup, MenuTrigger } from "~/components/ui/menu";
import type { PlannerTask } from "../data/plannerData.ts";
import { IconAction } from "./IconAction.tsx";
import { usePlanner } from "./plannerContext.ts";
import { ProjectChip } from "./ProjectChip.tsx";
import { AddToQueueAction, isFinished } from "./TaskRow.tsx";

/**
 * The list header in select mode: count, project, status, add to the marked
 * day, the bulk menu and exit. Every action ends select mode; bulk edits run
 * one call per task.
 */
export function BulkActions(props: {
  readonly selected: readonly PlannerTask[];
  readonly queueDate: string | null;
  readonly onExit: () => void;
  readonly onMoveUnder: () => void;
}) {
  const gt = useGT();
  const { store, projects } = usePlanner();
  const ids = props.selected.map((task) => task.id);
  const firstProject = props.selected[0]?.projectId ?? null;
  const mixedProject = props.selected.some((task) => task.projectId !== firstProject);
  const finished = props.selected.filter(isFinished).length;
  const state =
    finished === 0 ? "active" : finished === props.selected.length ? "finished" : "mixed";
  const run = (action: () => Promise<unknown>) => {
    props.onExit();
    void action();
  };
  const none = ids.length === 0;
  return (
    <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
      <span className="ml-1 text-sm font-semibold tabular-nums text-foreground">{ids.length}</span>
      <div className="flex min-w-0 items-center gap-1">
        <ProjectChip
          projects={projects}
          value={firstProject}
          mixed={mixedProject}
          disabled={none}
          onChange={(projectId) => {
            const moving = props.selected.filter((task) => task.projectId !== projectId);
            run(() => Promise.all(moving.map((task) => store.updateTask(task.id, { projectId }))));
          }}
        />
        {state !== "active" ? (
          <IconAction
            label={gt("Restore", { $context: "button that unarchives the selected tasks" })}
            variant="outline"
            disabled={none}
            onClick={() => run(() => store.restore(ids))}
          >
            <ArchiveRestoreIcon />
          </IconAction>
        ) : null}
        {state !== "finished" ? (
          <>
            <IconAction
              label={gt("Mark as done")}
              variant="outline"
              disabled={none}
              onClick={() => run(() => store.markDone(ids))}
            >
              <CircleCheckIcon />
            </IconAction>
            <IconAction
              label={gt("Archive", { $context: "button that archives the selected tasks" })}
              variant="outline"
              disabled={none}
              onClick={() => run(() => store.archive(ids))}
            >
              <ArchiveIcon />
            </IconAction>
          </>
        ) : null}
        <AddToQueueAction
          taskIds={ids}
          queueDate={props.queueDate}
          disabled={none}
          onDone={props.onExit}
        />
        <Menu>
          <MenuTrigger
            render={
              <Button size="icon-xs" variant="outline" aria-label={gt("More bulk actions")} />
            }
          >
            <MoreHorizontalIcon />
          </MenuTrigger>
          <MenuPopup align="end">
            <MenuItem disabled={none} onClick={() => run(() => store.reorder(ids, {}))}>
              {gt("Move tasks to top")}
            </MenuItem>
            <MenuItem disabled={none} onClick={props.onMoveUnder}>
              {gt("Move tasks under…")}
            </MenuItem>
          </MenuPopup>
        </Menu>
        <IconAction label={gt("Exit select mode")} variant="outline" onClick={props.onExit}>
          <XIcon />
        </IconAction>
      </div>
    </div>
  );
}
