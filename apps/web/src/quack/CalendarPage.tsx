import type { EnvironmentId, QuackScheduleEntry, QuackTask } from "@t3tools/contracts";
import { T, useGT, useLocale, useMessages } from "gt-react";
import { ChevronLeftIcon, ChevronRightIcon, PlusIcon, XIcon } from "lucide-react";
import { useState } from "react";

import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Menu, MenuItem, MenuPopup, MenuTrigger } from "~/components/ui/menu";
import { Skeleton } from "~/components/ui/skeleton";
import { cn } from "~/lib/utils";
import { useEnvironmentQuery } from "~/state/query";
import { useAtomCommand } from "~/state/use-atom-command";
import { addDays, isoDateToLocalDate, toIsoDate, weekDays, weekStart } from "./calendarWeek";
import { QuackPageShell } from "./QuackPageShell";
import { quackEnvironment, useQuackEnvironmentId, useQuackTasks } from "./state";

/** Quack: one week of the person's plan, Monday to Sunday, a column per day. */
export function CalendarPage() {
  const gt = useGT();
  // Read once on mount: today only moves on a reload, which is fine for a week view.
  const [today] = useState(() => toIsoDate(new Date()));
  const [start, setStart] = useState(() => weekStart(today));
  const environmentId = useQuackEnvironmentId();
  return (
    <QuackPageShell
      title={gt("Calendar")}
      actions={
        <>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={gt("Previous week")}
            onClick={() => setStart(addDays(start, -7))}
          >
            <ChevronLeftIcon />
          </Button>
          <Button size="sm" variant="outline" onClick={() => setStart(weekStart(today))}>
            <T>Today</T>
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={gt("Next week")}
            onClick={() => setStart(addDays(start, 7))}
          >
            <ChevronRightIcon />
          </Button>
        </>
      }
    >
      {environmentId === null ? null : (
        <CalendarWeek environmentId={environmentId} start={start} today={today} />
      )}
    </QuackPageShell>
  );
}

function CalendarWeek({
  environmentId,
  start,
  today,
}: {
  environmentId: EnvironmentId;
  start: string;
  today: string;
}) {
  const gt = useGT();
  const days = weekDays(start);
  const query = useEnvironmentQuery(
    quackEnvironment.schedule({ environmentId, input: { from: start, to: days[6]! } }),
    useMessages(),
  );
  const { tasks: allTasks } = useQuackTasks(environmentId);
  const openTasks = allTasks?.filter((task) => task.status === "To Do") ?? [];
  const tasksById = new Map((query.data?.tasks ?? []).map((task) => [task.id, task]));
  return (
    <div className="grid gap-2 p-4 md:grid-cols-7 md:p-6">
      {days.map((date) => (
        <CalendarDay
          key={date}
          environmentId={environmentId}
          date={date}
          isToday={date === today}
          entries={query.data?.entries.filter((entry) => entry.date === date) ?? null}
          tasksById={tasksById}
          openTasks={openTasks}
          loadingLabel={gt("Loading the calendar")}
        />
      ))}
    </div>
  );
}

function CalendarDay({
  environmentId,
  date,
  isToday,
  entries,
  tasksById,
  openTasks,
  loadingLabel,
}: {
  environmentId: EnvironmentId;
  date: string;
  isToday: boolean;
  entries: ReadonlyArray<QuackScheduleEntry> | null;
  tasksById: ReadonlyMap<string, QuackTask>;
  openTasks: ReadonlyArray<QuackTask>;
  loadingLabel: string;
}) {
  const locale = useLocale();
  const label = new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric" }).format(
    isoDateToLocalDate(date),
  );
  return (
    <section
      className={cn(
        "flex min-h-40 flex-col gap-1.5 rounded-lg border p-2",
        isToday && "border-primary",
      )}
    >
      <div className="flex items-center justify-between">
        <h2 className={cn("font-medium text-sm capitalize", isToday && "text-primary")}>{label}</h2>
        <AddToDayMenu environmentId={environmentId} date={date} openTasks={openTasks} />
      </div>
      {entries === null ? (
        <div role="status" aria-label={loadingLabel} className="flex flex-col gap-1.5">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-full" />
        </div>
      ) : (
        entries.map((entry) => (
          <CalendarEntry
            key={entry.id}
            environmentId={environmentId}
            entry={entry}
            title={tasksById.get(entry.taskId)?.title ?? ""}
          />
        ))
      )}
    </section>
  );
}

function CalendarEntry({
  environmentId,
  entry,
  title,
}: {
  environmentId: EnvironmentId;
  entry: QuackScheduleEntry;
  title: string;
}) {
  const gt = useGT();
  const update = useAtomCommand(quackEnvironment.updateScheduleEntry);
  const remove = useAtomCommand(quackEnvironment.removeFromSchedule);
  const done = entry.status === "done";
  return (
    <div className="flex min-h-8 items-center gap-1.5 rounded-md bg-muted/50 px-1.5 text-xs">
      <Checkbox
        checked={done}
        aria-label={done ? gt("Reopen") : gt("Mark as done")}
        onCheckedChange={(checked) =>
          void update({ environmentId, input: { id: entry.id, status: checked ? "done" : "open" } })
        }
      />
      {entry.startTime === null ? null : (
        <span className="shrink-0 text-muted-foreground tabular-nums">{entry.startTime}</span>
      )}
      <span className={cn("min-w-0 flex-1 truncate", done && "text-muted-foreground line-through")}>
        {title}
      </span>
      <Button
        size="icon-tiny"
        variant="ghost"
        aria-label={gt("Remove from the calendar")}
        onClick={() => void remove({ environmentId, input: { ids: [entry.id] } })}
      >
        <XIcon />
      </Button>
    </div>
  );
}

function AddToDayMenu({
  environmentId,
  date,
  openTasks,
}: {
  environmentId: EnvironmentId;
  date: string;
  openTasks: ReadonlyArray<QuackTask>;
}) {
  const gt = useGT();
  const add = useAtomCommand(quackEnvironment.addToSchedule);
  return (
    <Menu>
      <MenuTrigger
        render={
          <Button size="icon-tiny" variant="ghost" aria-label={gt("Add a task to this day")} />
        }
      >
        <PlusIcon />
      </MenuTrigger>
      <MenuPopup align="end">
        {openTasks.length === 0 ? (
          <MenuItem disabled>
            <T context="Quack: to-do items">No open tasks. Add one in Tasks.</T>
          </MenuItem>
        ) : (
          openTasks.map((task) => (
            <MenuItem
              key={task.id}
              onClick={() => void add({ environmentId, input: { taskIds: [task.id], date } })}
            >
              {task.title}
            </MenuItem>
          ))
        )}
      </MenuPopup>
    </Menu>
  );
}
