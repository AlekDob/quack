// Adapted from Up.computer (MIT), packages/tasks-web/src/planner/ui/WeekQueue.tsx
import { useDroppable } from "@dnd-kit/core";
import { useGT, useLocale } from "gt-react";
import { MoreHorizontalIcon } from "lucide-react";
import { useState } from "react";

import { MenuItem } from "~/components/ui/menu";
import { cn } from "~/lib/utils";
import type { PlannerEntry, PlannerTask } from "../data/plannerData.ts";
import { addDays, dateOfKey } from "@t3tools/shared/planner/dates";
import { DayTimingWindow } from "./DayTimingWindow.tsx";
import { QueueEntryCard, type EntryCardHandlers } from "./EntryCard.tsx";
import { EntryMenuHost, type EntryMenuTarget } from "./EntryMenu.tsx";
import { IconAction } from "./IconAction.tsx";
import { usePlanner } from "./plannerContext.ts";
import { PointMenu, pointBelow, type MenuPoint } from "./PointMenu.tsx";

/** Each shown date's entries in queue order. */
export interface DayEntries {
  readonly date: string;
  readonly entries: readonly PlannerEntry[];
}

/** Where a dragged item would land in a queue column: before an entry, or at the end. */
export interface QueueDropIndicator {
  readonly date: string;
  readonly beforeEntryId: string | null;
}

export interface WeekSelection {
  readonly active: boolean;
  readonly ids: ReadonlySet<string>;
}

/**
 * A day header: weekday and date, the date filled when it is the marked day
 * ("Add to queue" targets it). Its container wraps, so a narrow column puts
 * the date under the weekday.
 */
export function DayHeaderLabel(props: { readonly date: string; readonly marked: boolean }) {
  const locale = useLocale();
  const day = dateOfKey(props.date);
  return (
    <>
      <span className="text-xs font-semibold text-foreground">
        {day.toLocaleDateString(locale, { weekday: "short" })}
      </span>
      <span
        className={cn(
          "rounded-full px-1.5 text-xs font-semibold tabular-nums",
          props.marked ? "bg-primary text-primary-foreground" : "text-muted-foreground",
        )}
      >
        {day.getDate()}
      </span>
    </>
  );
}

function QueueDayColumn(props: {
  readonly day: DayEntries;
  readonly tasks: ReadonlyMap<string, PlannerTask>;
  readonly grid: boolean;
  readonly today: boolean;
  readonly marked: boolean;
  readonly selection: WeekSelection;
  readonly handlers: EntryCardHandlers;
  readonly indicator: string | null | undefined;
  readonly onMark: (date: string) => void;
  readonly onDayMenu: (date: string, point: MenuPoint) => void;
}) {
  const gt = useGT();
  const { date, entries } = props.day;
  const { setNodeRef } = useDroppable({
    id: `column-${date}`,
    data: { type: "queue-column", date },
  });
  const line = <div className="mx-2 my-1 h-px bg-foreground/30" />;
  return (
    <div
      ref={setNodeRef}
      data-queue-date={date}
      className={cn(
        "flex min-h-0 flex-col border-r",
        props.grid ? "min-w-0" : "min-w-56 flex-1",
        props.today ? "bg-background" : "bg-muted/30",
      )}
    >
      <div
        className="group relative flex shrink-0 cursor-pointer flex-wrap items-center justify-center gap-1 border-b px-2 py-2 hover:bg-accent/60"
        onClick={() => props.onMark(date)}
      >
        <DayHeaderLabel date={date} marked={props.marked} />
        <span className="absolute right-1 opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
          <IconAction
            label={gt("Day options")}
            size="icon-micro"
            onClick={(event) => {
              event.stopPropagation();
              props.onDayMenu(date, pointBelow(event.currentTarget));
            }}
          >
            <MoreHorizontalIcon />
          </IconAction>
        </span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
        <div className="flex min-h-24 flex-col gap-1">
          {entries.map((entry) => (
            <div key={entry.id}>
              {props.indicator === entry.id ? line : null}
              <QueueEntryCard
                entry={entry}
                task={props.tasks.get(entry.taskId)}
                selectMode={props.selection.active}
                selected={props.selection.ids.has(entry.id)}
                handlers={props.handlers}
              />
            </div>
          ))}
          {props.indicator === null ? line : null}
        </div>
      </div>
    </div>
  );
}

/** One column per shown day, entries in their order. */
export function WeekQueue(props: {
  readonly days: readonly DayEntries[];
  readonly tasks: ReadonlyMap<string, PlannerTask>;
  readonly markedDate: string | null;
  readonly onMark: (date: string) => void;
  readonly selection: WeekSelection;
  readonly handlers: EntryCardHandlers;
  readonly indicator: QueueDropIndicator | null;
  readonly entryMenu: EntryMenuTarget | null;
  readonly onEntryMenuClose: () => void;
}) {
  const gt = useGT();
  const { store, today } = usePlanner();
  const [dayMenu, setDayMenu] = useState<{ date: string; point: MenuPoint } | null>(null);
  const [timingDate, setTimingDate] = useState<string | null>(null);
  const grid = props.days.length === 7;
  const menuDay = dayMenu ? props.days.find((day) => day.date === dayMenu.date) : undefined;
  const timingDay = timingDate ? props.days.find((day) => day.date === timingDate) : undefined;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className={cn("min-h-0 flex-1", grid ? "grid grid-cols-7" : "flex overflow-x-auto")}>
        {props.days.map((day) => (
          <QueueDayColumn
            key={day.date}
            day={day}
            tasks={props.tasks}
            grid={grid}
            today={day.date === today}
            marked={day.date === props.markedDate}
            selection={props.selection}
            handlers={props.handlers}
            indicator={
              props.indicator?.date === day.date ? props.indicator.beforeEntryId : undefined
            }
            onMark={props.onMark}
            onDayMenu={(date, point) => setDayMenu({ date, point })}
          />
        ))}
      </div>
      <PointMenu point={dayMenu?.point ?? null} onClose={() => setDayMenu(null)}>
        {dayMenu ? (
          <>
            <MenuItem
              disabled={!menuDay?.entries.some((entry) => entry.status === "open")}
              // Moves to tomorrow (relative to today), not to the column's next day.
              onClick={() => void store.moveOpen(dayMenu.date, addDays(today, 1))}
            >
              {gt("Reschedule incomplete")}
            </MenuItem>
            <MenuItem
              disabled={(menuDay?.entries.length ?? 0) === 0}
              onClick={() => setTimingDate(dayMenu.date)}
            >
              {gt("Set time & duration")}
            </MenuItem>
          </>
        ) : null}
      </PointMenu>
      <EntryMenuHost target={props.entryMenu} onClose={props.onEntryMenuClose} />
      {timingDate ? (
        <DayTimingWindow
          entries={timingDay?.entries ?? []}
          tasks={props.tasks}
          onClose={() => setTimingDate(null)}
        />
      ) : null}
    </div>
  );
}
