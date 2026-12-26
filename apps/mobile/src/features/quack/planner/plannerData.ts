import type { MenuAction } from "@react-native-menu/menu";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type {
  QuackScheduleEntryId,
  QuackScheduleStatus,
  QuackTask,
  QuackTaskEditInput,
  QuackTaskId,
  QuackTaskKind,
} from "@t3tools/contracts/quack/planner";
import { dateOfKey, todayKey, type DateKey } from "@t3tools/shared/planner/dates";
import { useGT, useLocale } from "gt-react-native";

import { quackEnvironment } from "../../../state/quack";
import { useEnvironmentQuery } from "../../../state/query";
import { useAtomCommand } from "../../../state/use-atom-command";

/** Monday, as `Date.getDay` counts: the phone's week runs Monday to Sunday. */
export const WEEK_START_DAY = 1;

export function useQuackTasks(environmentId: EnvironmentId | null, archived: boolean) {
  const query = useEnvironmentQuery(
    environmentId === null ? null : quackEnvironment.tasks({ environmentId, input: { archived } }),
  );
  return { tasks: query.data?.tasks ?? null, error: query.error };
}

export function useQuackSchedule(environmentId: EnvironmentId | null, from: string, to: string) {
  const query = useEnvironmentQuery(
    environmentId === null
      ? null
      : quackEnvironment.schedule({ environmentId, input: { from, to } }),
  );
  return { schedule: query.data ?? null, error: query.error };
}

export const isFinished = (task: QuackTask) => task.archivedAt !== null || task.status === "Done";

/** The queue's order, as web lists it: rank, then id for ties. */
export function queueOf(tasks: ReadonlyArray<QuackTask>, kind: QuackTaskKind, finished: boolean) {
  return tasks
    .filter((task) => task.kind === kind && isFinished(task) === finished)
    .sort((left, right) => left.rank.localeCompare(right.rank) || left.id.localeCompare(right.id));
}

/**
 * The planner's writes. The server re-sends every list after a write and `useAtomCommand`
 * reports failures, so there is nothing to refresh or roll back here.
 */
export function usePlannerWrites(environmentId: EnvironmentId) {
  const create = useAtomCommand(quackEnvironment.createTask);
  const update = useAtomCommand(quackEnvironment.updateTask);
  const add = useAtomCommand(quackEnvironment.addToSchedule);
  const move = useAtomCommand(quackEnvironment.moveInSchedule);
  const updateEntry = useAtomCommand(quackEnvironment.updateScheduleEntry);
  const remove = useAtomCommand(quackEnvironment.removeFromSchedule);
  return {
    createTask: (title: string, kind: QuackTaskKind) =>
      void create({ environmentId, input: { title, kind } }),
    patchTask: (id: QuackTaskId, patch: Omit<QuackTaskEditInput, "id">) =>
      void update({ environmentId, input: { id, ...patch } }),
    schedule: (taskId: QuackTaskId, date: DateKey) =>
      void add({ environmentId, input: { taskIds: [taskId], date } }),
    setEntryStatus: (id: QuackScheduleEntryId, status: QuackScheduleStatus) =>
      void updateEntry({ environmentId, input: { id, status } }),
    moveEntry: (id: QuackScheduleEntryId, date: DateKey) =>
      void move({ environmentId, input: { ids: [id], date, placement: { at: "bottom" } } }),
    removeEntry: (id: QuackScheduleEntryId) => void remove({ environmentId, input: { ids: [id] } }),
  };
}

export type PlannerWrites = ReturnType<typeof usePlannerWrites>;

/** The short weekday and date in the phone's language. */
export function formatDay(key: DateKey, locale: string) {
  return dateOfKey(key).toLocaleDateString(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

/** "Today", else `formatDay`. */
export function useDayLabel() {
  const gt = useGT();
  const locale = useLocale();
  const today = todayKey();
  return (key: DateKey) =>
    key === today ? gt({ context: "a day in the planner week" })`Today` : formatDay(key, locale);
}

const DAY_ACTION_PREFIX = "day:";

/** A submenu with one action per day; `dayOfAction` reads the picked day back. */
export function dayMenuAction(
  title: string,
  days: ReadonlyArray<DateKey>,
  label: (key: DateKey) => string,
): MenuAction {
  return {
    id: "days",
    title,
    image: "calendar.badge.clock",
    subactions: days.map((key) => ({ id: `${DAY_ACTION_PREFIX}${key}`, title: label(key) })),
  };
}

export function dayOfAction(id: string): DateKey | null {
  return id.startsWith(DAY_ACTION_PREFIX) ? id.slice(DAY_ACTION_PREFIX.length) : null;
}
