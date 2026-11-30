// Adapted from Up.computer (MIT), packages/tasks-web/src/planner/ui/PlannerView.tsx (week pane and drag overlay)
import { DragOverlay, type DropAnimation } from "@dnd-kit/core";
import { createPortal } from "react-dom";

import type { PlannerTask } from "../data/plannerData.ts";
import { EntryDragPreview, TaskDragPreview, type EntryCardHandlers } from "./EntryCard.tsx";
import type { EntryMenuTarget } from "./EntryMenu.tsx";
import { usePlanner } from "./plannerContext.ts";
import type { ActiveDrag, DropIndicators } from "./usePlannerDnd.ts";
import { WeekCalendar } from "./WeekCalendar.tsx";
import { WeekQueue, type DayEntries, type WeekSelection } from "./WeekQueue.tsx";

/** The week under its header: the queue or the calendar, as the preferences say. */
export function PlannerWeek(props: {
  readonly days: readonly DayEntries[];
  readonly tasks: ReadonlyMap<string, PlannerTask>;
  readonly markedDate: string | null;
  readonly onMark: (date: string) => void;
  readonly selection: WeekSelection;
  readonly handlers: EntryCardHandlers;
  readonly indicators: DropIndicators;
  readonly entryMenu: EntryMenuTarget | null;
  readonly onEntryMenuClose: () => void;
}) {
  const { preferences } = usePlanner();
  const shared = {
    days: props.days,
    tasks: props.tasks,
    markedDate: props.markedDate,
    onMark: props.onMark,
    selection: props.selection,
    handlers: props.handlers,
    entryMenu: props.entryMenu,
    onEntryMenuClose: props.onEntryMenuClose,
  };
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1">
        {preferences.weekViewMode === "calendar" ? (
          <WeekCalendar {...shared} indicator={props.indicators.calendar} />
        ) : (
          <WeekQueue {...shared} indicator={props.indicators.queue} />
        )}
      </div>
    </div>
  );
}

/** What follows the pointer while dragging, over everything in a portal. */
export function PlannerDragOverlay(props: {
  readonly active: ActiveDrag | null;
  readonly dropAnimation: DropAnimation | null;
  readonly tasks: ReadonlyMap<string, PlannerTask>;
}) {
  const { active } = props;
  return createPortal(
    <DragOverlay dropAnimation={props.dropAnimation} className="pointer-events-none">
      {active?.kind === "task" ? (
        <TaskDragPreview task={active.task} />
      ) : active?.kind === "entry" ? (
        <EntryDragPreview
          entry={active.entry}
          task={props.tasks.get(active.entry.taskId)}
          count={active.count}
        />
      ) : null}
    </DragOverlay>,
    document.body,
  );
}
