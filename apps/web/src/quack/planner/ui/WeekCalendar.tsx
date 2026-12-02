// Adapted from Up.computer (MIT), packages/tasks-web/src/planner/ui/WeekCalendar.tsx
import { useDroppable } from "@dnd-kit/core";
import { useLocale } from "gt-react";
import { useEffect, useRef, useState } from "react";

import { cn } from "~/lib/utils";
import type { PlannerEntry, PlannerTask } from "../data/plannerData.ts";
import { scrollMemory } from "../data/preferences.ts";
import { layoutDay } from "@t3tools/shared/planner/calendarLayout";
import {
  SLOTS_IN_DAY,
  formatHourLabel,
  minutesToPixels,
  parseTimeToMinutes,
} from "@t3tools/shared/planner/time";
import { CalendarEntryCard, type EntryCardHandlers } from "./EntryCard.tsx";
import { EntryMenuHost, type EntryMenuTarget } from "./EntryMenu.tsx";
import { usePlanner } from "./plannerContext.ts";
import { DayHeaderLabel, type DayEntries, type WeekSelection } from "./WeekQueue.tsx";

export interface CalendarDropIndicator {
  readonly date: string;
  readonly startTime: string;
}

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const TIME_COLUMN = 72;

function minuteOfDay() {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

/** Minutes since midnight, refreshed once a minute for the current-time line (no animation). */
function useMinuteOfDay() {
  const [minute, setMinute] = useState(minuteOfDay);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- a once-a-minute timer for the current-time line
  useEffect(() => {
    const timer = setInterval(() => setMinute(minuteOfDay()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return minute;
}

function CalendarDayColumn(props: {
  readonly day: DayEntries;
  readonly tasks: ReadonlyMap<string, PlannerTask>;
  readonly today: boolean;
  readonly nowMinute: number;
  readonly preview: string | null;
  readonly selection: WeekSelection;
  readonly handlers: EntryCardHandlers;
  readonly onResize: (entry: PlannerEntry, durationMinutes: number) => void;
}) {
  const { preferences } = usePlanner();
  const { slotHeight, defaultTaskDuration, defaultRoutineDuration } = preferences;
  const { setNodeRef } = useDroppable({
    id: `calendar-day-${props.day.date}`,
    data: { type: "calendar-day", date: props.day.date },
  });
  const items = layoutDay(
    props.day.entries,
    (entry) =>
      props.tasks.get(entry.taskId)?.kind === "routine"
        ? defaultRoutineDuration
        : defaultTaskDuration,
    slotHeight,
  );
  const previewMinute = parseTimeToMinutes(props.preview);
  return (
    <div
      ref={setNodeRef}
      data-calendar-day={props.day.date}
      className={cn("relative border-r", props.today ? "bg-background" : "bg-muted/30")}
    >
      {HOURS.map((hour) => (
        <div
          key={hour}
          className="absolute inset-x-0 border-t border-border/70"
          style={{ top: hour * 4 * slotHeight }}
        />
      ))}
      {props.today ? (
        <div
          className="pointer-events-none absolute inset-x-0 z-20 h-0.5 bg-destructive/75"
          style={{ top: minutesToPixels(props.nowMinute, slotHeight) }}
        />
      ) : null}
      {previewMinute !== null ? (
        <div
          className="pointer-events-none absolute inset-x-0 z-20 border-t border-primary bg-primary/15"
          style={{ top: minutesToPixels(previewMinute, slotHeight), height: slotHeight }}
        />
      ) : null}
      {items.map((item) => (
        <CalendarEntryCard
          key={item.entry.id}
          entry={item.entry}
          task={props.tasks.get(item.entry.taskId)}
          position={item.position}
          duration={item.duration}
          selectMode={props.selection.active}
          selected={props.selection.ids.has(item.entry.id)}
          handlers={props.handlers}
          onResize={props.onResize}
        />
      ))}
    </div>
  );
}

/**
 * 24 hours in quarter-hour slots, timed entries by their time with
 * overlapping ones side by side. Untimed entries show in the queue view only.
 */
export function WeekCalendar(props: {
  readonly days: readonly DayEntries[];
  readonly tasks: ReadonlyMap<string, PlannerTask>;
  readonly markedDate: string | null;
  readonly onMark: (date: string) => void;
  readonly selection: WeekSelection;
  readonly handlers: EntryCardHandlers;
  readonly indicator: CalendarDropIndicator | null;
  readonly entryMenu: EntryMenuTarget | null;
  readonly onEntryMenuClose: () => void;
}) {
  const locale = useLocale();
  const { store, preferences, today } = usePlanner();
  const onResize = (entry: PlannerEntry, durationMinutes: number) =>
    void store.updateEntry({ id: entry.id, durationMinutes });
  const scrollRef = useRef<HTMLDivElement>(null);
  const nowMinute = useMinuteOfDay();
  const slotHeight = preferences.slotHeight;
  const columns = `${TIME_COLUMN}px repeat(${props.days.length}, minmax(0, 1fr))`;

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- restores and follows the scroller's DOM position in local storage
  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    const memory = scrollMemory("calendar");
    element.scrollTop = memory.read() ?? minutesToPixels(8 * 60, slotHeight);
    return memory.follow(element);
  }, [slotHeight]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="grid shrink-0 border-b" style={{ gridTemplateColumns: columns }}>
        <div className="border-r" />
        {props.days.map((day) => (
          <button
            key={day.date}
            type="button"
            className={cn(
              "flex flex-wrap items-center justify-center gap-1 border-r px-2 py-2 hover:bg-accent/60",
              day.date === today && "bg-background",
            )}
            onClick={() => props.onMark(day.date)}
          >
            <DayHeaderLabel date={day.date} marked={day.date === props.markedDate} />
          </button>
        ))}
      </div>
      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto">
        <div
          className="grid"
          style={{ gridTemplateColumns: columns, height: SLOTS_IN_DAY * slotHeight }}
        >
          <div className="relative border-r">
            {HOURS.map((hour) => (
              <span
                key={hour}
                className="absolute right-2 -translate-y-1/2 whitespace-nowrap text-xs text-muted-foreground tabular-nums first:translate-y-0"
                style={{ top: hour * 4 * slotHeight }}
              >
                {formatHourLabel(hour, locale)}
              </span>
            ))}
          </div>
          {props.days.map((day) => (
            <CalendarDayColumn
              key={day.date}
              day={day}
              tasks={props.tasks}
              today={day.date === today}
              nowMinute={nowMinute}
              preview={props.indicator?.date === day.date ? props.indicator.startTime : null}
              selection={props.selection}
              handlers={props.handlers}
              onResize={onResize}
            />
          ))}
        </div>
      </div>
      <EntryMenuHost target={props.entryMenu} onClose={props.onEntryMenuClose} />
    </div>
  );
}
