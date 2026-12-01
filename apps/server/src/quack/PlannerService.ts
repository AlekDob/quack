import {
  QUACK_SCHEDULE_RANGE_MAX_DAYS,
  QuackError,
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
  type ThreadId,
} from "@t3tools/contracts";
import { randomUuidV4 } from "@t3tools/provider-core/server/randomUuid";
import { appendDailyBlock, taskBlockText } from "@t3tools/shared/quackNotes";
import * as Context from "effect/Context";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as PubSub from "effect/PubSub";
import * as Schema from "effect/Schema";
import * as SqlClient from "effect/sql/SqlClient";
import * as Stream from "effect/Stream";

import { decodeTasks, TASK_COLUMNS } from "./notes/taskIndex.ts";
import { renamedTaskPath, taskNoteBody, taskNotePath, withOrigin } from "./notes/taskNotes.ts";
import { NotesService } from "./NotesService.ts";
import { dailyPath, romeDayId, titleFromPath } from "./notes/noteText.ts";
import {
  centeredRanks,
  daysInRange,
  placementNeighbours,
  ranksBetween,
  taskNeighbours,
} from "./plannerRules.ts";
import { ensureQuackTables } from "./QuackTables.ts";
import { liveRead } from "./quackQueries.ts";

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

const encodeStrings = Schema.encodeEffect(Schema.fromJsonString(Schema.Array(Schema.String)));

const make = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  const notes = yield* NotesService;
  yield* ensureQuackTables();
  const changes = yield* PubSub.sliding<void>(1);
  const notify = PubSub.publish(changes, undefined);
  // Tasks are notes: an edit from the Notes page refreshes the planner too.
  yield* Stream.fromPubSub(notes.changes).pipe(
    Stream.filter((change) => change.tasksChanged),
    Stream.runForEach(() => notify),
    Effect.forkScoped,
  );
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

  /** Lower-case note paths, so a new task note never overwrites another note. */
  const takenPaths = Effect.map(
    sql<{ readonly path: string }>`SELECT path FROM quack_notes`,
    (rows) => new Set(rows.map((row) => row.path.toLowerCase())),
  );
  const notePathOf = Effect.fn("PlannerService.notePathOf")(function* (id: QuackTaskId) {
    const [row] = yield* sql<{ readonly path: string | null }>`
      SELECT note_path AS path FROM quack_tasks WHERE id = ${id}`;
    if (row?.path == null) return yield* fail(`Task ${id} has no note.`);
    return row.path;
  });

  /** A task note and its #task block at the end of today's journal, in one transaction. */
  const writeWithDaily = Effect.fn("PlannerService.writeWithDaily")(function* (
    path: string,
    body: string,
    id: QuackTaskId,
    millis: number,
  ) {
    const day = romeDayId(millis);
    const daily = dailyPath(day);
    const current = yield* notes.read(daily, "alek");
    const block = taskBlockText({ done: false, title: titleFromPath(path), tags: ["#task"], id });
    const put = [
      { path: daily, body: appendDailyBlock(current?.body, day, block) },
      { path, body: withOrigin(body, daily) },
    ];
    yield* notes.apply({ put, remove: [] });
  });

  /** Writes the task into its note; the index follows in the same transaction. */
  const createTask = Effect.fn("PlannerService.createTask")(function* (
    input: QuackTaskCreateInput,
    author: TaskAuthor,
  ) {
    const { value, iso: at } = yield* now;
    const id = QuackTaskId.make(yield* randomUuidV4);
    const kind = input.kind ?? "task";
    const path = taskNotePath(kind, input.title, yield* takenPaths);
    const body = taskNoteBody(
      {
        id,
        projectId: input.projectId ?? null,
        description: input.description ?? "",
        status: "To Do",
        kind,
        tags: input.tags ?? [],
        notBefore: input.notBefore ?? null,
        due: input.due ?? null,
        createdBy: author.createdBy,
        sourceThreadId: author.sourceThreadId,
        createdAt: at,
        completedAt: null,
        archivedAt: null,
      },
      undefined,
      // A Papero's task is read by that Papero (and the user); the user's by every agent.
      author.createdBy === "user" ? undefined : author.createdBy,
    );
    // The user's own tasks also land in today's journal; a Papero's do not.
    if (author.createdBy === "user" && kind === "task")
      yield* writeWithDaily(path, body, id, DateTime.toEpochMillis(value));
    else yield* notes.write(path, body, "alek");
    return yield* findTask(id);
  }, Effect.mapError(storageError));

  /** The note path after a title or kind change: a rename, or the same path. */
  const renamedPath = (path: string, task: QuackTask) =>
    Effect.map(takenPaths, (taken) => renamedTaskPath(path, task, taken));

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
    const at = (yield* now).iso;
    if (placement !== undefined) {
      yield* sql.withTransaction(
        Effect.gen(function* () {
          const rank = yield* rankAt(id, placement, at);
          yield* sql`UPDATE quack_tasks SET rank = ${rank} WHERE id = ${id}`;
        }),
      );
      yield* notify;
    }
    const changes = withoutUndefined(patch);
    if (Object.keys(changes).length === 0 && archived === undefined) return yield* findTask(id);
    const status = input.status ?? before.status;
    const after: QuackTask = {
      ...before,
      ...changes,
      status,
      archivedAt:
        archived === undefined ? before.archivedAt : archived ? (before.archivedAt ?? at) : null,
      completedAt: status === before.status ? before.completedAt : status === "Done" ? at : null,
    };
    const path = yield* notePathOf(id);
    const target = yield* renamedPath(path, after);
    if (target !== path) yield* notes.move(path, target, "alek");
    const current = yield* notes.read(target, "alek");
    yield* notes.write(target, taskNoteBody(after, current?.body), "alek");
    return yield* findTask(id);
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

export const layer = Layer.effect(PlannerService, make);
