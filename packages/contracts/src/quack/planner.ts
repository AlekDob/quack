// Quack: the person's own to-do list and its calendar. No task ever starts an agent.
import * as Schema from "effect/Schema";

import { IsoDateTime, ProjectId, ThreadId, TrimmedNonEmptyString } from "../baseSchemas.ts";

export const QuackTaskId = TrimmedNonEmptyString.pipe(Schema.brand("QuackTaskId"));
export type QuackTaskId = typeof QuackTaskId.Type;

export const QuackScheduleEntryId = TrimmedNonEmptyString.pipe(
  Schema.brand("QuackScheduleEntryId"),
);
export type QuackScheduleEntryId = typeof QuackScheduleEntryId.Type;

/** Opaque, lexicographically sortable position (16 hex digits). */
export const QuackRank = Schema.String.check(Schema.isPattern(/^[0-9a-f]{16}$/));

/** A calendar day in the person's time zone, YYYY-MM-DD. */
export const QuackDate = Schema.String.check(
  Schema.isPattern(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/),
  Schema.makeFilter((date: string) => {
    const [year, month, day] = date.split("-").map(Number) as [number, number, number];
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    const days = month === 2 ? (leap ? 29 : 28) : [4, 6, 9, 11].includes(month) ? 30 : 31;
    return day <= days || "Expected an existing calendar date";
  }),
);

/** A wall-clock time, HH:MM. */
export const QuackTime = Schema.String.check(Schema.isPattern(/^([01]\d|2[0-3]):[0-5]\d$/));

export const QuackDuration = Schema.Int.check(
  Schema.isGreaterThanOrEqualTo(1),
  Schema.isLessThanOrEqualTo(1440),
);

const QUACK_TASK_OPEN = "To Do";
const QUACK_TASK_DONE = "Done";
export const QuackTaskStatus = Schema.Literals([QUACK_TASK_OPEN, QUACK_TASK_DONE]);
export type QuackTaskStatus = typeof QuackTaskStatus.Type;

/** A routine is planned again and again: its calendar entries never follow its status. */
export const QuackTaskKind = Schema.Literals(["task", "routine"]);
export type QuackTaskKind = typeof QuackTaskKind.Type;

const tags = Schema.Array(TrimmedNonEmptyString.check(Schema.isMaxLength(60))).check(
  Schema.isMaxLength(20),
);
const title = TrimmedNonEmptyString.check(Schema.isMaxLength(300));
const description = Schema.String.check(Schema.isMaxLength(20_000));

export const QuackTask = Schema.Struct({
  id: QuackTaskId,
  rank: QuackRank,
  projectId: Schema.NullOr(ProjectId),
  title,
  description,
  status: QuackTaskStatus,
  kind: QuackTaskKind,
  tags,
  /** Not to plan before this day. */
  notBefore: Schema.NullOr(QuackDate),
  due: Schema.NullOr(QuackDate),
  /** "user", or the id of the Papero that wrote it. */
  createdBy: TrimmedNonEmptyString,
  sourceThreadId: Schema.NullOr(ThreadId),
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
  completedAt: Schema.NullOr(IsoDateTime),
  archivedAt: Schema.NullOr(IsoDateTime),
  /** The Brain note the task lives in (tasks are notes); null before its first save. */
  notePath: Schema.optional(Schema.NullOr(Schema.String)),
});
export type QuackTask = typeof QuackTask.Type;

export const QuackTaskCreateInput = Schema.Struct({
  title,
  description: Schema.optional(description),
  projectId: Schema.optional(Schema.NullOr(ProjectId)),
  kind: Schema.optional(QuackTaskKind),
  tags: Schema.optional(tags),
  notBefore: Schema.optional(Schema.NullOr(QuackDate)),
  due: Schema.optional(Schema.NullOr(QuackDate)),
});
export type QuackTaskCreateInput = typeof QuackTaskCreateInput.Type;

/** Patches a task; `archived` archives or restores it. */
export const QuackTaskUpdateInput = Schema.Struct({
  id: QuackTaskId,
  title: Schema.optional(title),
  description: Schema.optional(description),
  projectId: Schema.optional(Schema.NullOr(ProjectId)),
  status: Schema.optional(QuackTaskStatus),
  kind: Schema.optional(QuackTaskKind),
  tags: Schema.optional(tags),
  notBefore: Schema.optional(Schema.NullOr(QuackDate)),
  due: Schema.optional(Schema.NullOr(QuackDate)),
  archived: Schema.optional(Schema.Boolean),
});
export type QuackTaskUpdateInput = typeof QuackTaskUpdateInput.Type;

/** Where a task goes in the list: first, or next to another task. */
export const QuackTaskPlacement = Schema.Union([
  Schema.Struct({ at: Schema.Literal("top") }),
  Schema.Struct({ before: QuackTaskId }),
  Schema.Struct({ after: QuackTaskId }),
]);
export type QuackTaskPlacement = typeof QuackTaskPlacement.Type;

/** The app's task edit: an update that can also move the task (the MCP tools cannot). */
export const QuackTaskEditInput = Schema.Struct({
  ...QuackTaskUpdateInput.fields,
  placement: Schema.optional(QuackTaskPlacement),
});
export type QuackTaskEditInput = typeof QuackTaskEditInput.Type;

export const QuackTaskListInput = Schema.Struct({
  /** Archived tasks instead of the active ones. */
  archived: Schema.optional(Schema.Boolean),
});
export type QuackTaskListInput = typeof QuackTaskListInput.Type;

export const QuackTaskListResult = Schema.Struct({ tasks: Schema.Array(QuackTask) });
export type QuackTaskListResult = typeof QuackTaskListResult.Type;

/** `done`: it happened. `skipped`: planned, not done, not carried over. */
export const QuackScheduleStatus = Schema.Literals(["open", "done", "skipped"]);
export type QuackScheduleStatus = typeof QuackScheduleStatus.Type;

export const QuackScheduleEntry = Schema.Struct({
  id: QuackScheduleEntryId,
  taskId: QuackTaskId,
  date: QuackDate,
  /** Order within the date. */
  position: QuackRank,
  /** Null: an untimed entry. */
  startTime: Schema.NullOr(QuackTime),
  /** Null: the client's default duration. */
  durationMinutes: Schema.NullOr(QuackDuration),
  status: QuackScheduleStatus,
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
});
export type QuackScheduleEntry = typeof QuackScheduleEntry.Type;

/**
 * Where entries go within their date. Without one, a timed entry goes before the first entry
 * that starts later, any other entry goes last.
 */
export const QuackSchedulePlacement = Schema.Union([
  Schema.Struct({ at: Schema.Literals(["top", "bottom"]) }),
  Schema.Struct({ before: QuackScheduleEntryId }),
  Schema.Struct({ after: QuackScheduleEntryId }),
]);
export type QuackSchedulePlacement = typeof QuackSchedulePlacement.Type;

export const QUACK_SCHEDULE_RANGE_MAX_DAYS = 62;
const entryIds = Schema.Array(QuackScheduleEntryId).check(
  Schema.isMinLength(1),
  Schema.isMaxLength(200),
);

/** From `from` to `to`, both included, at most 62 days. */
export const QuackScheduleRangeInput = Schema.Struct({ from: QuackDate, to: QuackDate });
export type QuackScheduleRangeInput = typeof QuackScheduleRangeInput.Type;

/** Entries by date and position, and every task they reference, once. */
export const QuackScheduleRangeResult = Schema.Struct({
  entries: Schema.Array(QuackScheduleEntry),
  tasks: Schema.Array(QuackTask),
});
export type QuackScheduleRangeResult = typeof QuackScheduleRangeResult.Type;

export const QuackScheduleAddInput = Schema.Struct({
  taskIds: Schema.Array(QuackTaskId).check(Schema.isMinLength(1), Schema.isMaxLength(200)),
  date: QuackDate,
  placement: Schema.optional(QuackSchedulePlacement),
  startTime: Schema.optional(QuackTime),
  durationMinutes: Schema.optional(QuackDuration),
});
export type QuackScheduleAddInput = typeof QuackScheduleAddInput.Type;

/** Moves entries, in their current order, to a date; timing given here replaces theirs. */
export const QuackScheduleMoveInput = Schema.Struct({
  ids: entryIds,
  date: QuackDate,
  placement: Schema.optional(QuackSchedulePlacement),
  startTime: Schema.optional(Schema.NullOr(QuackTime)),
  durationMinutes: Schema.optional(Schema.NullOr(QuackDuration)),
});
export type QuackScheduleMoveInput = typeof QuackScheduleMoveInput.Type;

/** Patches one entry in place; null clears a timing field. */
export const QuackScheduleUpdateInput = Schema.Struct({
  id: QuackScheduleEntryId,
  status: Schema.optional(QuackScheduleStatus),
  startTime: Schema.optional(Schema.NullOr(QuackTime)),
  durationMinutes: Schema.optional(Schema.NullOr(QuackDuration)),
});
export type QuackScheduleUpdateInput = typeof QuackScheduleUpdateInput.Type;

export const QuackScheduleRemoveInput = Schema.Struct({ ids: entryIds });
export type QuackScheduleRemoveInput = typeof QuackScheduleRemoveInput.Type;

/** The entries a write created or changed; for a remove, the removed ones. */
export const QuackScheduleWriteResult = Schema.Struct({
  entries: Schema.Array(QuackScheduleEntry),
});
export type QuackScheduleWriteResult = typeof QuackScheduleWriteResult.Type;
