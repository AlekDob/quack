// The task behind a #task block, from the same live lists the planner reads, and the writes its
// field chips make: the calendar day (first entry from today on) and the due date.
import type { QuackScheduleEntryId, QuackTaskId } from "@t3tools/contracts";
import { useMessages } from "gt-react";

import { useEnvironmentQuery } from "~/state/query";
import { useAtomCommand } from "~/state/use-atom-command";
import { addDays, todayKey } from "../../planner/logic/dates.ts";
import { quackEnvironment } from "../../state";
import { useNotes } from "../ui/NotesContext.ts";

// ponytail: Data sees entries up to 61 days ahead (the server's range cap); later ones show "—".
const AHEAD_DAYS = 61;

export function useBlockTask(id: string) {
  const { environmentId } = useNotes();
  const messages = useMessages();
  const today = todayKey();
  const tasks = useEnvironmentQuery(
    quackEnvironment.tasks({ environmentId, input: { archived: false } }),
    messages,
  );
  const schedule = useEnvironmentQuery(
    quackEnvironment.schedule({
      environmentId,
      input: { from: today, to: addDays(today, AHEAD_DAYS) },
    }),
    messages,
  );
  const task = tasks.data?.tasks.find((each) => each.id === id) ?? null;
  const entry = schedule.data?.entries.find((each) => each.taskId === id) ?? null;
  return { task, entry, today, ...useBlockTaskWrites(id, entry?.id ?? null) };
}

function useBlockTaskWrites(id: string, entryId: QuackScheduleEntryId | null) {
  const { environmentId } = useNotes();
  const update = useAtomCommand(quackEnvironment.updateTask);
  const add = useAtomCommand(quackEnvironment.addToSchedule);
  const move = useAtomCommand(quackEnvironment.moveInSchedule);
  const remove = useAtomCommand(quackEnvironment.removeFromSchedule);
  const taskId = id as QuackTaskId;
  const ids = entryId === null ? [] : [entryId];
  return {
    setDue: (due: string | null) => void update({ environmentId, input: { id: taskId, due } }),
    /** Moves the task's calendar entry to `date`, creates one, or (null) removes it. */
    setDay: (date: string | null) => {
      if (date === null) void (ids.length > 0 && remove({ environmentId, input: { ids } }));
      else if (ids.length > 0) void move({ environmentId, input: { ids, date } });
      else void add({ environmentId, input: { taskIds: [taskId], date } });
    },
  };
}
