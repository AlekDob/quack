// Adapted from Up.computer (MIT), packages/tasks-web/src/planner/ui/TaskList.tsx
import { useDroppable } from "@dnd-kit/core";
import { useGT } from "gt-react";
import { useEffect, useRef, useState } from "react";

import { MenuItem, MenuSeparator } from "~/components/ui/menu";
import { Skeleton } from "~/components/ui/skeleton";
import { cn } from "~/lib/utils";
import type { PlannerTask } from "../data/plannerData.ts";
import { scrollMemory } from "../data/preferences.ts";
import type { ScheduleProgressCount } from "../logic/progress.ts";
import { ListEmptyState } from "./ListEmptyState.tsx";
import { usePlanner } from "./plannerContext.ts";
import { PointMenu, type MenuPoint } from "./PointMenu.tsx";
import { LIST_CLASS, LIST_SCROLL_CLASS, ROW_CLASS } from "./rowShell.ts";
import { useOpenTaskNote } from "./openTaskNote.ts";
import { MoveBelowDialog } from "./TaskDialogs.tsx";
import { isFinished, TaskRow } from "./TaskRow.tsx";

export interface ListDropIndicator {
  readonly taskId: string;
  readonly position: "above" | "below";
}

/** Rows shaped like the real ones while the first list arrives. */
function ListSkeleton() {
  const gt = useGT();
  return (
    <div role="status" aria-label={gt("Loading your tasks")}>
      {Array.from({ length: 5 }, (_, index) => (
        <div key={index} className={ROW_CLASS}>
          <Skeleton className="h-5 w-2/3" />
          <div className="mt-2 flex gap-1">
            <Skeleton className="h-6 w-24" />
            <Skeleton className="h-6 w-6" />
            <Skeleton className="h-6 w-6" />
            <Skeleton className="h-6 w-6" />
          </div>
        </div>
      ))}
    </div>
  );
}

function EmptyList(props: { readonly showArchived: boolean; readonly routine: boolean }) {
  const gt = useGT();
  if (props.showArchived)
    return (
      <ListEmptyState
        title={props.routine ? gt("No done or archived routines") : gt("No done or archived tasks")}
      />
    );
  return props.routine ? (
    <ListEmptyState
      title={gt("No routines yet")}
      hint={gt("Click + to add a habit or chore that repeats on a schedule.")}
    />
  ) : (
    <ListEmptyState
      title={gt("No tasks yet")}
      hint={gt("Click + to add one, or ask any chat to plan the work for you.")}
    />
  );
}

/**
 * The rows in their order and the bottom drop zone. The move dialog is shared
 * with the header's bulk controls.
 */
export function TaskList(props: {
  readonly tasks: readonly PlannerTask[];
  readonly loading: boolean;
  /** The ordered active list, for "Move below another task" from the archive view too. */
  readonly activeTasks: readonly PlannerTask[];
  readonly showArchived: boolean;
  readonly progress: ReadonlyMap<string, ScheduleProgressCount>;
  readonly queueDate: string | null;
  readonly selectMode: boolean;
  readonly selectedIds: ReadonlySet<string>;
  readonly onSelectModeChange: (selectMode: boolean) => void;
  readonly onToggleSelected: (taskId: string) => void;
  readonly indicator: ListDropIndicator | null;
  /** Task ids for "Move below another task", or null while the dialog is closed. */
  readonly moving: readonly string[] | null;
  readonly onMovingChange: (ids: readonly string[] | null) => void;
  readonly centered: boolean;
}) {
  const gt = useGT();
  const { store, kind } = usePlanner();
  const routine = kind === "routine";
  const results = props.tasks;
  const [menu, setMenu] = useState<{ task: PlannerTask; point: MenuPoint } | null>(null);
  const { moving, onMovingChange: setMoving } = props;
  const { setNodeRef: setBottomNode } = useDroppable({
    id: "task-list-bottom",
    data: { type: "list-bottom" },
  });
  const scrollRef = useRef<HTMLDivElement>(null);
  const openNote = useOpenTaskNote();

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- restores and follows the scroller's DOM position in local storage
  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    const memory = scrollMemory(props.showArchived ? "archive" : "active");
    element.scrollTop = memory.read() ?? 0;
    return memory.follow(element);
  }, [props.showArchived]);

  const moveSource = moving?.length === 1 && !props.selectMode ? props.activeTasks : results;
  const moveCandidates = moving ? moveSource.filter((task) => !moving.includes(task.id)) : [];
  const createNear = (task: PlannerTask, where: "above" | "below") =>
    void store.createTask({
      title: routine ? gt("New routine") : gt("New task"),
      description: "",
      projectId: task.projectId,
      kind,
      ...(where === "above" ? { beforeTaskId: task.id } : { afterTaskId: task.id }),
    });
  const empty = !props.loading && results.length === 0;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div ref={scrollRef} className={LIST_SCROLL_CLASS}>
        <div
          className={cn(
            props.centered ? `mx-auto max-w-3xl ${LIST_CLASS}` : LIST_CLASS,
            empty && "flex h-full flex-col",
          )}
        >
          {props.loading ? (
            <ListSkeleton />
          ) : empty ? (
            <EmptyList showArchived={props.showArchived} routine={routine} />
          ) : (
            results.map((task) => (
              <TaskRow
                key={task.id}
                task={task}
                progress={props.progress.get(task.id)}
                selectMode={props.selectMode}
                selected={props.selectedIds.has(task.id)}
                queueDate={props.showArchived ? null : props.queueDate}
                indicator={props.indicator?.taskId === task.id ? props.indicator.position : null}
                onToggleSelected={props.onToggleSelected}
                onMenu={(target, point) => setMenu({ task: target, point })}
              />
            ))
          )}
          <div ref={setBottomNode} className="h-6" />
        </div>
      </div>

      <PointMenu point={menu?.point ?? null} onClose={() => setMenu(null)}>
        {menu ? (
          <>
            <MenuItem disabled={!menu.task.notePath} onClick={() => openNote(menu.task)}>
              {gt("Open note")}
            </MenuItem>
            <MenuSeparator />
            <MenuItem onClick={() => createNear(menu.task, "above")}>
              {routine ? gt("Create routine above") : gt("Create task above")}
            </MenuItem>
            <MenuItem onClick={() => createNear(menu.task, "below")}>
              {routine ? gt("Create routine below") : gt("Create task below")}
            </MenuItem>
            <MenuItem onClick={() => void store.reorder([menu.task.id], {})}>
              {gt("Move to top")}
            </MenuItem>
            <MenuItem onClick={() => setMoving([menu.task.id])}>
              {routine ? gt("Move below another routine") : gt("Move below another task")}
            </MenuItem>
            <MenuSeparator />
            {isFinished(menu.task) ? (
              <MenuItem onClick={() => void store.restore([menu.task.id])}>
                {gt("Restore", { $context: "button that unarchives the task" })}
              </MenuItem>
            ) : (
              <MenuItem onClick={() => void store.archive([menu.task.id])}>
                {routine ? gt("Archive routine") : gt("Archive task")}
              </MenuItem>
            )}
          </>
        ) : null}
      </PointMenu>

      <MoveBelowDialog
        open={moving !== null}
        movingCount={moving?.length ?? 0}
        candidates={moveCandidates}
        onOpenChange={(open) => {
          if (!open) setMoving(null);
        }}
        onPick={(targetId) => {
          const ids = moving ?? [];
          if (props.selectMode) props.onSelectModeChange(false);
          void store.reorder(ids, { afterTaskId: targetId });
        }}
      />
    </div>
  );
}
