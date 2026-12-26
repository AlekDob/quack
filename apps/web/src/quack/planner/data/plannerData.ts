// Adapted from Up.computer (MIT), packages/tasks-web/src/planner/data/plannerStore.ts and hooks.ts
/**
 * The planner's data over Quack's live subscriptions: the person's tasks
 * (active and archived), the entries of the days on screen, and a window of
 * entries around today for progress chips and detail windows. The server
 * re-sends every list after a write, so there is no optimistic layer.
 */
import type { EnvironmentId, ProjectId } from "@t3tools/contracts/baseSchemas";
import type {
  QuackScheduleEntry,
  QuackScheduleEntryId,
  QuackSchedulePlacement,
  QuackTask,
  QuackTaskId,
  QuackTaskPlacement,
} from "@t3tools/contracts/quack/planner";
import { useMessages } from "gt-react";

import { useEnvironmentQuery } from "~/state/query";
import { useAtomCommand } from "~/state/use-atom-command";
import { quackEnvironment } from "../../state";
import { addDays } from "@t3tools/shared/planner/dates";
import { countProgress, type ScheduleProgressCount } from "@t3tools/shared/planner/progress";
import type { PlannerKind } from "./preferences.ts";

export type PlannerTask = QuackTask;
export type PlannerEntry = QuackScheduleEntry;

export interface PlannerSnapshot {
  readonly view: {
    readonly tasks: ReadonlyMap<string, PlannerTask>;
    /** Entries of each loaded date, in queue order. */
    readonly days: ReadonlyMap<string, readonly PlannerEntry[]>;
  };
  /** Entries of each task within the progress window. */
  readonly schedules: ReadonlyMap<string, readonly PlannerEntry[]>;
  /** False until both task lists arrived. */
  readonly loaded: boolean;
}

/** Days around today whose entries feed progress chips and detail windows (the server's 62-day cap). */
// ponytail: progress counts only this window, not a task's whole history; add a server count when it matters.
function progressWindowOf(today: string) {
  return { from: addDays(today, -30), to: addDays(today, 31) };
}

function groupBy<T>(items: readonly T[], keyOf: (item: T) => string) {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return groups;
}

function useSchedule(environmentId: EnvironmentId, from: string, to: string) {
  const messages = useMessages();
  return useEnvironmentQuery(
    quackEnvironment.schedule({ environmentId, input: { from, to } }),
    messages,
  );
}

function useTaskList(environmentId: EnvironmentId, archived: boolean) {
  const messages = useMessages();
  return useEnvironmentQuery(
    quackEnvironment.tasks({ environmentId, input: { archived } }),
    messages,
  );
}

/** Everything the planner shows; `range` is the dates on screen. */
export function usePlannerSnapshot(
  environmentId: EnvironmentId,
  range: { readonly from: string; readonly to: string },
  today: string,
): PlannerSnapshot {
  const active = useTaskList(environmentId, false);
  const archived = useTaskList(environmentId, true);
  // One day more on each side, as wande, so moving to the next day is already loaded.
  const visible = useSchedule(environmentId, addDays(range.from, -1), addDays(range.to, 1));
  const window = progressWindowOf(today);
  const around = useSchedule(environmentId, window.from, window.to);
  const tasks = new Map<string, PlannerTask>();
  for (const source of [around.data?.tasks, visible.data?.tasks, archived.data?.tasks]) {
    for (const task of source ?? []) tasks.set(task.id, task);
  }
  for (const task of active.data?.tasks ?? []) tasks.set(task.id, task);
  return {
    view: { tasks, days: groupBy(visible.data?.entries ?? [], (entry) => entry.date) },
    schedules: groupBy(around.data?.entries ?? [], (entry) => entry.taskId),
    loaded: active.data !== null && archived.data !== null,
  };
}

const isFinished = (task: PlannerTask) => task.archivedAt !== null || task.status === "Done";

/** The list's tasks in rank order: open ones, or the done and archived ones. */
export function listTasks(
  snapshot: PlannerSnapshot,
  kind: PlannerKind,
  finished: boolean,
): readonly PlannerTask[] {
  return [...snapshot.view.tasks.values()]
    .filter((task) => task.kind === kind && isFinished(task) === finished)
    .toSorted(
      (left, right) => left.rank.localeCompare(right.rank) || left.id.localeCompare(right.id),
    );
}

/** Progress chips of list rows; routines count the `week` only (wande). */
export function progressOf(
  snapshot: PlannerSnapshot,
  week: { readonly from: string; readonly to: string } | null,
): ReadonlyMap<string, ScheduleProgressCount> {
  const progress = new Map<string, ScheduleProgressCount>();
  for (const [taskId, entries] of snapshot.schedules) {
    progress.set(taskId, countProgress(entries, week ?? undefined));
  }
  return progress;
}

export type ReorderAnchor =
  | { readonly beforeTaskId: string }
  | { readonly afterTaskId: string }
  /** No neighbor: first. */
  | {};

export type TaskPatch = Partial<Pick<PlannerTask, "title" | "description" | "status">> & {
  readonly projectId?: string | null;
};

const taskId = (id: string) => id as QuackTaskId;
const entryId = (id: string) => id as QuackScheduleEntryId;
const entryIds = (ids: readonly string[]) => ids.map(entryId);

function placementOf(anchor: ReorderAnchor): QuackTaskPlacement {
  if ("beforeTaskId" in anchor) return { before: taskId(anchor.beforeTaskId) };
  if ("afterTaskId" in anchor) return { after: taskId(anchor.afterTaskId) };
  return { at: "top" };
}

export type EntryPlacement = QuackSchedulePlacement;

export interface EntryTimingInput {
  readonly startTime?: string | null;
  readonly durationMinutes?: number | null;
}

/** Writes, under the store method names the ported components call. Each resolves true on success. */
export type PlannerActions = ReturnType<typeof usePlannerActions>;

const succeeded = (result: { readonly _tag: string }) => result._tag === "Success";

export function usePlannerActions(environmentId: EnvironmentId, snapshot: PlannerSnapshot) {
  const createCommand = useAtomCommand(quackEnvironment.createTask);
  const updateCommand = useAtomCommand(quackEnvironment.updateTask);
  const addCommand = useAtomCommand(quackEnvironment.addToSchedule);
  const moveCommand = useAtomCommand(quackEnvironment.moveInSchedule);
  const updateEntryCommand = useAtomCommand(quackEnvironment.updateScheduleEntry);
  const removeCommand = useAtomCommand(quackEnvironment.removeFromSchedule);
  const update = (
    input: Omit<Parameters<typeof updateCommand>[0]["input"], "id"> & { id: string },
  ) => updateCommand({ environmentId, input: { ...input, id: taskId(input.id) } }).then(succeeded);
  const each = async (ids: readonly string[], write: (id: string) => Promise<boolean>) => {
    let ok = true;
    for (const id of ids) ok = (await write(id)) && ok;
    return ok;
  };
  const add = (input: {
    readonly taskIds: readonly string[];
    readonly date: string;
    readonly placement?: EntryPlacement;
    readonly startTime?: string | null;
    readonly durationMinutes?: number | null;
  }) =>
    addCommand({
      environmentId,
      input: {
        taskIds: input.taskIds.map(taskId),
        date: input.date,
        ...(input.placement ? { placement: input.placement } : {}),
        ...(input.startTime ? { startTime: input.startTime } : {}),
        ...(input.durationMinutes ? { durationMinutes: input.durationMinutes } : {}),
      },
    }).then(succeeded);
  const entryById = (id: string) =>
    [...snapshot.view.days.values(), ...snapshot.schedules.values()]
      .flat()
      .find((entry) => entry.id === id);
  return {
    async createTask(input: {
      readonly title: string;
      readonly description: string;
      readonly projectId?: string | null;
      readonly kind?: PlannerKind;
      readonly beforeTaskId?: string;
      readonly afterTaskId?: string;
    }): Promise<boolean> {
      const created = await createCommand({
        environmentId,
        input: {
          title: input.title,
          description: input.description,
          projectId: (input.projectId ?? null) as ProjectId | null,
          kind: input.kind ?? "task",
        },
      });
      if (created._tag !== "Success") return false;
      const anchor = input.beforeTaskId
        ? { beforeTaskId: input.beforeTaskId }
        : input.afterTaskId
          ? { afterTaskId: input.afterTaskId }
          : null;
      return anchor === null || update({ id: created.value.id, placement: placementOf(anchor) });
    },
    updateTask: (id: string, patch: TaskPatch) =>
      update({
        id,
        ...(patch.title !== undefined ? { title: patch.title } : {}),
        ...(patch.description !== undefined ? { description: patch.description } : {}),
        ...(patch.status !== undefined ? { status: patch.status } : {}),
        ...(patch.projectId !== undefined
          ? { projectId: patch.projectId as ProjectId | null }
          : {}),
      }),
    markDone: (ids: readonly string[]) => each(ids, (id) => update({ id, status: "Done" })),
    archive: (ids: readonly string[]) => each(ids, (id) => update({ id, archived: true })),
    /** Back in the active list: unarchived, and To Do again when it was done. */
    restore: (ids: readonly string[]) =>
      each(ids, (id) => update({ id, archived: false, status: "To Do" })),
    /** Moves tasks as a block, in the given order, next to `anchor`; no anchor is the top. */
    reorder: async (ids: readonly string[], anchor: ReorderAnchor) => {
      let ok = true;
      let previous: string | null = null;
      for (const id of ids) {
        const placement: QuackTaskPlacement =
          previous === null ? placementOf(anchor) : { after: taskId(previous) };
        ok = (await update({ id, placement })) && ok;
        previous = id;
      }
      return ok;
    },
    addEntries: add,
    moveEntries: (
      input: {
        readonly ids: readonly string[];
        readonly date: string;
        readonly placement?: EntryPlacement;
      } & EntryTimingInput,
    ) =>
      moveCommand({
        environmentId,
        input: {
          ...input,
          ids: entryIds(input.ids),
          ...(input.placement ? { placement: input.placement } : {}),
        },
      }).then(succeeded),
    updateEntry: (
      input: { readonly id: string; readonly status?: PlannerEntry["status"] } & EntryTimingInput,
    ) =>
      updateEntryCommand({ environmentId, input: { ...input, id: entryId(input.id) } }).then(
        succeeded,
      ),
    deleteEntries: (ids: readonly string[]) =>
      removeCommand({ environmentId, input: { ids: entryIds(ids) } }).then(succeeded),
    /** Copies entries, with their timing, to each date; `top` keeps their order. */
    copyEntries: async (input: {
      readonly ids: readonly string[];
      readonly dates: readonly string[];
      readonly placement: { readonly at: "top" | "bottom" };
    }) => {
      const entries = input.ids.flatMap((id) => entryById(id) ?? []);
      const ordered = input.placement.at === "top" ? entries.toReversed() : entries;
      let ok = true;
      for (const date of input.dates) {
        for (const entry of ordered) {
          ok =
            (await add({
              taskIds: [entry.taskId],
              date,
              placement: input.placement,
              startTime: entry.startTime,
              durationMinutes: entry.durationMinutes,
            })) && ok;
        }
      }
      return ok;
    },
    /** "Reschedule incomplete": every open entry of a day to the end of another. */
    moveOpen: async (fromDate: string, toDate: string) => {
      const open = (snapshot.view.days.get(fromDate) ?? []).filter(
        (entry) => entry.status === "open",
      );
      if (open.length === 0) return true;
      return moveCommand({
        environmentId,
        input: {
          ids: entryIds(open.map((entry) => entry.id)),
          date: toDate,
          placement: { at: "bottom" },
        },
      }).then(succeeded);
    },
  };
}
