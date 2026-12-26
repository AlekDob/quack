import type { ThreadId } from "@t3tools/contracts/baseSchemas";
import {
  QUACK_SCHEDULE_RANGE_MAX_DAYS,
  QuackScheduleEntry,
  QuackScheduleEntryId,
  QuackTask,
  QuackTaskId,
  type QuackScheduleAddInput,
  type QuackScheduleMoveInput,
  type QuackScheduleRangeInput,
  type QuackScheduleRangeResult,
  type QuackScheduleRemoveInput,
  type QuackScheduleUpdateInput,
  type QuackScheduleWriteResult,
  type QuackTaskCreateInput,
  type QuackTaskListInput,
  type QuackTaskEditInput,
  type QuackTaskListResult,
  type QuackTaskPlacement,
} from "@t3tools/contracts/quack/planner";
import { QuackError } from "@t3tools/contracts/quack/rpc";
import { randomUuidV4 } from "@t3tools/provider-core/server/randomUuid";
import * as Context from "effect/Context";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as PubSub from "effect/PubSub";
import * as Schema from "effect/Schema";
import * as SqlClient from "effect/sql/SqlClient";
import type * as Stream from "effect/Stream";

import {
  centeredRanks,
  daysInRange,
  followTaskState,
  placementNeighbours,
  ranksBetween,
  taskNeighbours,
} from "./plannerRules.ts";
import { QuackChanges, layer as QuackChangesLayer } from "./QuackChanges.ts";
import { ensureQuackTables } from "./QuackTables.ts";
import { liveRead } from "./quackQueries.ts";
import { addTaskToDaily, writeTaskNote } from "./tasks/taskNoteWriter.ts";
import { decodeTasks, TASK_COLUMNS } from "./tasks/taskRows.ts";

/** Who writes a task: the user, or a Papero from its chat. */
interface TaskAuthor {
  readonly createdBy: string;
  readonly sourceThreadId: ThreadId | null;
}

export class PlannerService extends Context.Service<
  PlannerService,
  {
    readonly listTasks: (
      input: QuackTaskListInput,
    ) => Effect.Effect<QuackTaskListResult, QuackError>;
    readonly subscribeTasks: (
      input: QuackTaskListInput,
    ) => Stream.Stream<QuackTaskListResult, QuackError>;
    readonly createTask: (
      input: QuackTaskCreateInput,
      author: TaskAuthor,
    ) => Effect.Effect<QuackTask, QuackError>;
    readonly updateTask: (input: QuackTaskEditInput) => Effect.Effect<QuackTask, QuackError>;
    readonly scheduleRange: (
      input: QuackScheduleRangeInput,
    ) => Effect.Effect<QuackScheduleRangeResult, QuackError>;
    readonly subscribeSchedule: (
      input: QuackScheduleRangeInput,
    ) => Stream.Stream<QuackScheduleRangeResult, QuackError>;
    readonly scheduleAdd: (
      input: QuackScheduleAddInput,
    ) => Effect.Effect<QuackScheduleWriteResult, QuackError>;
    readonly scheduleMove: (
      input: QuackScheduleMoveInput,
    ) => Effect.Effect<QuackScheduleWriteResult, QuackError>;
    readonly scheduleUpdate: (
      input: QuackScheduleUpdateInput,
    ) => Effect.Effect<QuackScheduleWriteResult, QuackError>;
    readonly scheduleRemove: (
      input: QuackScheduleRemoveInput,
    ) => Effect.Effect<QuackScheduleWriteResult, QuackError>;
  }
>()("t3/quack/PlannerService") {}

const decodeEntries = Schema.decodeUnknownEffect(Schema.Array(QuackScheduleEntry));

const ENTRY_COLUMNS = `id, task_id AS "taskId", date, position, start_time AS "startTime",
  duration_minutes AS "durationMinutes", status, created_at AS "createdAt", updated_at AS "updatedAt"`;

const fail = (message: string) => new QuackError({ message });
const isQuackError = Schema.is(QuackError);
const storageError = (cause: unknown) =>
  isQuackError(cause)
    ? cause
    : new QuackError({ message: "Quack could not read or save the tasks. Try again.", cause });

/** The calendar's date now, in the server's time zone, which is the person's on a desktop. */
const localDate = (now: DateTime.Utc) =>
  DateTime.formatIsoDate(DateTime.setZone(now, DateTime.zoneMakeLocal()));
const encodeStrings = Schema.encodeEffect(Schema.fromJsonString(Schema.Array(Schema.String)));

const make = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* ensureQuackTables();
  const { tasks: changes, notes: noteChanges } = yield* QuackChanges;
  const notify = PubSub.publish(changes, undefined);
  /** Tasks are notes: a task write changed its note (and maybe a journal block) too. */
  const notifyBoth = Effect.andThen(notify, PubSub.publish(noteChanges, undefined));
  const now = Effect.map(DateTime.now, (value) => ({ value, iso: DateTime.formatIso(value) }));

  const selectTasks = (where: string, params: ReadonlyArray<string | null>) =>
    sql
      .unsafe(`SELECT ${TASK_COLUMNS} FROM quack_tasks WHERE ${where} ORDER BY rank`, params)
      .pipe(Effect.flatMap(decodeTasks));
  const findTask = Effect.fn("PlannerService.findTask")(function* (id: QuackTaskId) {
    const [task] = yield* selectTasks("id = ?", [id]);
    if (task === undefined) return yield* fail(`Task ${id} does not exist.`);
    return task;
  });
  const selectEntries = (where: string, params: ReadonlyArray<string>) =>
    sql
      .unsafe(
        `SELECT ${ENTRY_COLUMNS} FROM quack_schedule_entries WHERE ${where} ORDER BY date, position`,
        params,
      )
      .pipe(Effect.flatMap(decodeEntries));
  const writeEntry = (entry: QuackScheduleEntry) =>
    sql`INSERT INTO quack_schedule_entries (id, task_id, date, position, start_time,
        duration_minutes, status, created_at, updated_at)
      VALUES (${entry.id}, ${entry.taskId}, ${entry.date}, ${entry.position}, ${entry.startTime},
        ${entry.durationMinutes}, ${entry.status}, ${entry.createdAt}, ${entry.updatedAt})
      ON CONFLICT (id) DO UPDATE SET date = excluded.date, position = excluded.position,
        start_time = excluded.start_time, duration_minutes = excluded.duration_minutes,
        status = excluded.status, updated_at = excluded.updated_at`;
  const removeEntries = (ids: ReadonlyArray<string>) =>
    ids.length === 0
      ? Effect.void
      : Effect.flatMap(
          encodeStrings(ids),
          (json) => sql`DELETE FROM quack_schedule_entries
          WHERE id IN (SELECT value FROM json_each(${json}))`,
        );

  const listTasks = Effect.fn("PlannerService.listTasks")(function* (input: QuackTaskListInput) {
    const tasks = yield* selectTasks(
      input.archived === true ? "archived_at IS NOT NULL" : "archived_at IS NULL",
      [],
    );
    return { tasks };
  }, Effect.mapError(storageError));

  const lastRank = Effect.gen(function* () {
    const last = yield* sql<{ readonly rank: string }>`
      SELECT rank FROM quack_tasks ORDER BY rank DESC LIMIT 1`;
    const next = ranksBetween(last[0]?.rank ?? null, null, 1)?.[0];
    if (next === undefined) return yield* fail("The task list is full. Archive some tasks first.");
    return next;
  });

  const createTask = Effect.fn("PlannerService.createTask")(function* (
    input: QuackTaskCreateInput,
    author: TaskAuthor,
  ) {
    const at = (yield* now).iso;
    const id = QuackTaskId.make(yield* randomUuidV4);
    const first = yield* sql<{ readonly rank: string }>`
        SELECT rank FROM quack_tasks ORDER BY rank LIMIT 1`;
    // New tasks go first; past the bottom of the rank space they go last instead.
    const rank = ranksBetween(null, first[0]?.rank ?? null, 1)?.[0] ?? (yield* lastRank);
    yield* sql.withTransaction(
      Effect.gen(function* () {
        yield* sql`INSERT INTO quack_tasks (id, rank, project_id, title, description, status, kind,
              tags, not_before, due, created_by, source_thread_id, created_at, updated_at)
            VALUES (${id}, ${rank}, ${input.projectId ?? null}, ${input.title},
              ${input.description ?? ""}, 'To Do', ${input.kind ?? "task"},
              ${yield* encodeStrings(input.tags ?? [])}, ${input.notBefore ?? null},
              ${input.due ?? null}, ${author.createdBy}, ${author.sourceThreadId}, ${at}, ${at})`;
        yield* writeNewTaskNote(yield* findTask(id));
      }),
    );
    yield* notifyBoth;
    return yield* findTask(id);
  }, Effect.mapError(storageError));

  /** A task is a note; the user's own tasks also land in today's journal, a Papero's do not. */
  const writeNewTaskNote = Effect.fn("PlannerService.writeNewTaskNote")(function* (
    task: QuackTask,
  ) {
    const inJournal = task.createdBy === "user" && task.kind === "task";
    const origin = inJournal ? yield* addTaskToDaily(sql, task) : undefined;
    yield* writeTaskNote(sql, task, { syncOrigin: false, ...(origin ? { origin } : {}) });
  });

  /** The rank that puts a task at `placement`, rebalancing every rank when the gap is used up. */
  const rankAt = Effect.fn("PlannerService.rankAt")(function* (
    id: QuackTaskId,
    placement: QuackTaskPlacement,
    at: string,
  ) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const others = (yield* sql<{ readonly id: string; readonly rank: string }>`
          SELECT id, rank FROM quack_tasks ORDER BY rank`).filter((row) => row.id !== id);
      const neighbours = taskNeighbours(others, placement);
      if (typeof neighbours === "string") return yield* fail(neighbours);
      const rank = ranksBetween(neighbours.lower, neighbours.upper, 1)?.[0];
      if (rank !== undefined) return rank;
      const spread = centeredRanks(others.length);
      yield* Effect.forEach(
        others,
        (row, index) =>
          sql`UPDATE quack_tasks SET rank = ${spread[index]!}, updated_at = ${at}
            WHERE id = ${row.id}`,
        { discard: true },
      );
    }
    return yield* fail("The task list is full. Archive some tasks first.");
  });

  const updateTask = Effect.fn("PlannerService.updateTask")(function* (input: QuackTaskEditInput) {
    const { id, archived, placement, ...patch } = input;
    const before = yield* findTask(id);
    const { value, iso: at } = yield* now;
    const status = input.status ?? before.status;
    const archivedAt =
      archived === undefined ? before.archivedAt : archived ? (before.archivedAt ?? at) : null;
    const completedAt =
      status === before.status ? before.completedAt : status === "Done" ? at : null;
    const after: QuackTask = {
      ...before,
      ...withoutUndefined(patch),
      status,
      archivedAt,
      completedAt,
      updatedAt: at,
    };
    const follow = followTaskState({
      entries: yield* selectEntries("task_id = ?", [before.id]),
      from: { status: before.status, kind: before.kind, archived: before.archivedAt !== null },
      to: { status, kind: after.kind, archived: archivedAt !== null },
      today: localDate(value),
      at,
      doneAt: before.completedAt,
    });
    const tagsJson = yield* encodeStrings(after.tags);
    yield* sql.withTransaction(
      Effect.gen(function* () {
        if (placement !== undefined) {
          const rank = yield* rankAt(id, placement, at);
          yield* sql`UPDATE quack_tasks SET rank = ${rank} WHERE id = ${id}`;
        }
        yield* sql`UPDATE quack_tasks SET title = ${after.title},
              description = ${after.description}, project_id = ${after.projectId},
              status = ${after.status}, kind = ${after.kind}, tags = ${tagsJson},
              not_before = ${after.notBefore}, due = ${after.due}, updated_at = ${at},
              completed_at = ${completedAt}, archived_at = ${archivedAt}
            WHERE id = ${after.id}`;
        yield* Effect.forEach(follow.updated, writeEntry, { discard: true });
        yield* removeEntries(follow.removed.map((entry) => entry.id));
        // A move in the list changes no field the note holds.
        if (Object.keys(withoutUndefined(patch)).length > 0 || archived !== undefined)
          yield* writeTaskNote(sql, after, { syncOrigin: true });
      }),
    );
    yield* notifyBoth;
    return placement === undefined ? after : yield* findTask(id);
  }, Effect.mapError(storageError));

  const scheduleRange = Effect.fn("PlannerService.scheduleRange")(function* (
    input: QuackScheduleRangeInput,
  ) {
    const days = daysInRange(input.from, input.to);
    if (days < 1 || days > QUACK_SCHEDULE_RANGE_MAX_DAYS)
      return yield* fail(
        `A calendar range is 1 to ${QUACK_SCHEDULE_RANGE_MAX_DAYS} days, from before to.`,
      );
    const entries = yield* selectEntries("date >= ? AND date <= ?", [input.from, input.to]);
    const taskIds = [...new Set(entries.map((entry) => entry.taskId))];
    const tasks =
      taskIds.length === 0
        ? []
        : yield* selectTasks(`id IN (SELECT value FROM json_each(?))`, [
            yield* encodeStrings(taskIds),
          ]);
    return { entries, tasks };
  }, Effect.mapError(storageError));

  /** New positions for `count` entries on `date`, rebalancing the date when its gap is used up. */
  const positionsOn = Effect.fn("PlannerService.positionsOn")(function* (input: {
    readonly date: string;
    readonly count: number;
    readonly placement: QuackScheduleAddInput["placement"];
    readonly startTime: string | null;
    readonly excluding: ReadonlySet<string>;
    readonly at: string;
  }) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const onDate = (yield* selectEntries("date = ?", [input.date])).filter(
        (entry) => !input.excluding.has(entry.id),
      );
      const neighbours = placementNeighbours(onDate, input.placement, input.startTime);
      if (typeof neighbours === "string") return yield* fail(neighbours);
      const ranks = ranksBetween(neighbours.lower, neighbours.upper, input.count);
      if (ranks !== null) return ranks;
      const spread = centeredRanks(onDate.length);
      yield* Effect.forEach(
        onDate,
        (entry, index) => writeEntry({ ...entry, position: spread[index]!, updatedAt: input.at }),
        { discard: true },
      );
    }
    return yield* fail("That day has too many entries to place more.");
  });

  const scheduleAdd = Effect.fn("PlannerService.scheduleAdd")(function* (
    input: QuackScheduleAddInput,
  ) {
    const at = (yield* now).iso;
    yield* Effect.forEach(input.taskIds, findTask, { discard: true });
    const entries = yield* sql.withTransaction(
      Effect.gen(function* () {
        const positions = yield* positionsOn({
          date: input.date,
          count: input.taskIds.length,
          placement: input.placement,
          startTime: input.startTime ?? null,
          excluding: new Set(),
          at,
        });
        return yield* Effect.forEach(input.taskIds, (taskId, index) =>
          Effect.gen(function* () {
            const entry: QuackScheduleEntry = {
              id: QuackScheduleEntryId.make(yield* randomUuidV4),
              taskId,
              date: input.date,
              position: positions[index]!,
              startTime: input.startTime ?? null,
              durationMinutes: input.durationMinutes ?? null,
              status: "open",
              createdAt: at,
              updatedAt: at,
            };
            yield* writeEntry(entry);
            return entry;
          }),
        );
      }),
    );
    yield* notify;
    return { entries };
  }, Effect.mapError(storageError));

  const entriesById = Effect.fn("PlannerService.entriesById")(function* (
    ids: ReadonlyArray<QuackScheduleEntryId>,
  ) {
    const entries = yield* selectEntries(`id IN (SELECT value FROM json_each(?))`, [
      yield* encodeStrings(ids),
    ]);
    const missing = ids.find((id) => !entries.some((entry) => entry.id === id));
    if (missing !== undefined) return yield* fail(`Calendar entry ${missing} does not exist.`);
    return entries;
  });

  const scheduleMove = Effect.fn("PlannerService.scheduleMove")(function* (
    input: QuackScheduleMoveInput,
  ) {
    const at = (yield* now).iso;
    const entries = yield* sql.withTransaction(
      Effect.gen(function* () {
        const moving = yield* entriesById(input.ids);
        const positions = yield* positionsOn({
          date: input.date,
          count: moving.length,
          placement: input.placement,
          startTime: input.startTime ?? moving[0]?.startTime ?? null,
          excluding: new Set(input.ids),
          at,
        });
        const moved = moving.map((entry, index): QuackScheduleEntry => ({
          ...entry,
          date: input.date,
          position: positions[index]!,
          startTime: input.startTime === undefined ? entry.startTime : input.startTime,
          durationMinutes:
            input.durationMinutes === undefined ? entry.durationMinutes : input.durationMinutes,
          updatedAt: at,
        }));
        yield* Effect.forEach(moved, writeEntry, { discard: true });
        return moved;
      }),
    );
    yield* notify;
    return { entries };
  }, Effect.mapError(storageError));

  const scheduleUpdate = Effect.fn("PlannerService.scheduleUpdate")(function* (
    input: QuackScheduleUpdateInput,
  ) {
    const [entry] = yield* entriesById([input.id]);
    const updated: QuackScheduleEntry = {
      ...entry!,
      ...withoutUndefined({
        status: input.status,
        startTime: input.startTime,
        durationMinutes: input.durationMinutes,
      }),
      updatedAt: (yield* now).iso,
    };
    yield* writeEntry(updated);
    yield* notify;
    return { entries: [updated] };
  }, Effect.mapError(storageError));

  const scheduleRemove = Effect.fn("PlannerService.scheduleRemove")(function* (
    input: QuackScheduleRemoveInput,
  ) {
    const entries = yield* entriesById(input.ids);
    yield* removeEntries(input.ids);
    yield* notify;
    return { entries };
  }, Effect.mapError(storageError));

  const live = <A>(read: Effect.Effect<A, QuackError>) => liveRead(changes, read);

  return PlannerService.of({
    listTasks,
    subscribeTasks: (input) => live(listTasks(input)),
    createTask,
    updateTask,
    scheduleRange,
    subscribeSchedule: (input) => live(scheduleRange(input)),
    scheduleAdd,
    scheduleMove,
    scheduleUpdate,
    scheduleRemove,
  });
});

/** Drops keys whose value is undefined, so a patch spread keeps the fields it leaves out. */
function withoutUndefined<T extends object>(value: T) {
  return Object.fromEntries(Object.entries(value).filter(([, field]) => field !== undefined)) as {
    [K in keyof T]?: Exclude<T[K], undefined>;
  };
}

export const layer = Layer.effect(PlannerService, make).pipe(Layer.provide(QuackChangesLayer));
