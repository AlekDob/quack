// The task behind a #task block, from the same live lists the planner reads, and the writes its
// field chips make: the calendar day (the first entry from today on) and the due date.
import {
  QUACK_SCHEDULE_RANGE_MAX_DAYS,
  type QuackScheduleEntryId,
  type QuackTaskId,
} from "@t3tools/contracts/quack/planner";
import { addDays } from "@t3tools/shared/planner/dates";
import { useMessages } from "gt-react";

import { useEnvironmentQuery } from "~/state/query";
import { useAtomCommand } from "~/state/use-atom-command";
import { useTodayKey } from "../planner/data/preferences";
import { quackEnvironment } from "../state";
import { useNotesContext } from "./notesContext";

// ponytail: Date sees entries up to the server's range cap ahead; later ones show "–".
const AHEAD_DAYS = QUACK_SCHEDULE_RANGE_MAX_DAYS - 1;

export function useBlockTask(id: string) {
  const { environmentId } = useNotesContext();
  const messages = useMessages();
  const today = useTodayKey();
  const tasks = useEnvironmentQuery(quackEnvironment.tasks({ environmentId, input: {} }), messages);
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
  const { environmentId } = useNotesContext();
  const update = useAtomCommand(quackEnvironment.updateTask);
  const add = useAtomCommand(quackEnvironment.addToSchedule);
  const move = useAtomCommand(quackEnvironment.moveInSchedule);
  const remove = useAtomCommand(quackEnvironment.removeFromSchedule);
  // The marker's id is the task's id: the server wrote it.
  const taskId = id as QuackTaskId;
  const ids = entryId === null ? [] : [entryId];
  return {
    setDue: (due: string | null) => void update({ environmentId, input: { id: taskId, due } }),
    /** Moves the task's calendar entry to `date`, creates one, or (null) removes it. */
    setDay: (date: string | null) => {
      if (date === null) {
        if (ids.length > 0) void remove({ environmentId, input: { ids } });
      } else if (ids.length > 0) void move({ environmentId, input: { ids, date } });
      else void add({ environmentId, input: { taskIds: [taskId], date } });
    },
  };
}
