// Adapted from Up.computer (MIT), packages/tasks-web/src/planner/ui/TaskDialogs.tsx
import { part, plural, useGT } from "gt-react";

import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogDescription,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "~/components/ui/dialog";
import type { PlannerTask } from "../data/plannerData.ts";

/** "Move below another task" and "Move tasks under…": pick the task the moved ones go under. */
export function MoveBelowDialog(props: {
  readonly open: boolean;
  readonly movingCount: number;
  readonly candidates: readonly PlannerTask[];
  readonly onPick: (taskId: string) => void;
  readonly onOpenChange: (open: boolean) => void;
}) {
  const gt = useGT();
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogPopup>
        <DialogHeader>
          <DialogTitle>
            {props.movingCount === 1
              ? gt`Move below another task`
              : gt`${plural({ count: props.movingCount }, { one: part`Move ${{ count: props.movingCount }} task under…`, other: part`Move ${{ count: props.movingCount }} tasks under…` })}`}
          </DialogTitle>
          <DialogDescription>{gt`Pick the task they go under.`}</DialogDescription>
        </DialogHeader>
        <DialogPanel>
          {props.candidates.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted-foreground">
              {gt`No other tasks to move under.`}
            </p>
          ) : (
            <div className="flex flex-col">
              {props.candidates.map((task) => (
                <Button
                  key={task.id}
                  variant="ghost"
                  className="justify-start"
                  onClick={() => {
                    props.onPick(task.id);
                    props.onOpenChange(false);
                  }}
                >
                  <span className="truncate">{task.title}</span>
                </Button>
              ))}
            </div>
          )}
        </DialogPanel>
      </DialogPopup>
    </Dialog>
  );
}
