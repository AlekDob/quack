// Quack: WebSocket methods for Paperi, tasks, the calendar and Notes. rpc.ts adds them to WsRpcGroup.
import * as Schema from "effect/Schema";
import * as Rpc from "effect/rpc/Rpc";

import {
  AuthOrchestrationOperateScope,
  AuthOrchestrationReadScope,
  EnvironmentAuthorizationError,
} from "../auth.ts";
import {
  Papero,
  PaperoCreateInput,
  PaperoListResult,
  PaperoMemory,
  PaperoMemoryForgetInput,
  PaperoMemoryResult,
  PaperoMemoryWriteInput,
  PaperoRef,
  PaperoUpdateInput,
} from "./paperi.ts";
import {
  QuackScheduleAddInput,
  QuackScheduleMoveInput,
  QuackScheduleRangeInput,
  QuackScheduleRangeResult,
  QuackScheduleRemoveInput,
  QuackScheduleUpdateInput,
  QuackScheduleWriteResult,
  QuackTask,
  QuackTaskCreateInput,
  QuackTaskEditInput,
  QuackTaskListInput,
  QuackTaskListResult,
} from "./planner.ts";
import {
  QuackNote,
  QuackNoteMoveInput,
  QuackNoteRef,
  QuackNoteResult,
  QuackNoteSearchInput,
  QuackNoteSearchResult,
  QuackNotesApplyInput,
  QuackNotesIndexEvent,
  QuackNoteWriteInput,
} from "./notes.ts";

export class QuackError extends Schema.TaggedError<QuackError>()("QuackError", {
  message: Schema.String,
  cause: Schema.optional(Schema.Defect()),
}) {}

export const QUACK_WS_METHODS = {
  paperiSubscribe: "quack.paperi.subscribe",
  paperiCreate: "quack.paperi.create",
  paperiUpdate: "quack.paperi.update",
  paperiRemove: "quack.paperi.remove",
  paperiSubscribeMemory: "quack.paperi.subscribeMemory",
  paperiRemember: "quack.paperi.remember",
  paperiForget: "quack.paperi.forget",
  tasksSubscribe: "quack.tasks.subscribe",
  tasksCreate: "quack.tasks.create",
  tasksUpdate: "quack.tasks.update",
  scheduleSubscribe: "quack.schedule.subscribe",
  scheduleAdd: "quack.schedule.add",
  scheduleMove: "quack.schedule.move",
  scheduleUpdate: "quack.schedule.update",
  scheduleRemove: "quack.schedule.remove",
  notesSubscribeIndex: "quack.notes.subscribeIndex",
  notesSubscribeNote: "quack.notes.subscribeNote",
  notesWrite: "quack.notes.write",
  notesApply: "quack.notes.apply",
  notesRemove: "quack.notes.remove",
  notesMove: "quack.notes.move",
  notesSearch: "quack.notes.search",
} as const;

/** The streaming methods; client-runtime keeps them out of its unary commands. */
export type QuackSubscriptionRpcTag =
  | typeof QUACK_WS_METHODS.paperiSubscribe
  | typeof QUACK_WS_METHODS.paperiSubscribeMemory
  | typeof QUACK_WS_METHODS.tasksSubscribe
  | typeof QUACK_WS_METHODS.scheduleSubscribe
  | typeof QUACK_WS_METHODS.notesSubscribeIndex
  | typeof QUACK_WS_METHODS.notesSubscribeNote;

const error = Schema.Union([QuackError, EnvironmentAuthorizationError]);
const M = QUACK_WS_METHODS;

export const QUACK_WS_RPCS = [
  Rpc.make(M.paperiSubscribe, {
    payload: Schema.Struct({}),
    success: PaperoListResult,
    error,
    stream: true,
  }),
  Rpc.make(M.paperiCreate, { payload: PaperoCreateInput, success: Papero, error }),
  Rpc.make(M.paperiUpdate, { payload: PaperoUpdateInput, success: Papero, error }),
  Rpc.make(M.paperiRemove, { payload: PaperoRef, success: Schema.Struct({}), error }),
  Rpc.make(M.paperiSubscribeMemory, {
    payload: PaperoRef,
    success: PaperoMemoryResult,
    error,
    stream: true,
  }),
  Rpc.make(M.paperiRemember, { payload: PaperoMemoryWriteInput, success: PaperoMemory, error }),
  Rpc.make(M.paperiForget, { payload: PaperoMemoryForgetInput, success: Schema.Struct({}), error }),
  Rpc.make(M.tasksSubscribe, {
    payload: QuackTaskListInput,
    success: QuackTaskListResult,
    error,
    stream: true,
  }),
  Rpc.make(M.tasksCreate, { payload: QuackTaskCreateInput, success: QuackTask, error }),
  Rpc.make(M.tasksUpdate, { payload: QuackTaskEditInput, success: QuackTask, error }),
  Rpc.make(M.scheduleSubscribe, {
    payload: QuackScheduleRangeInput,
    success: QuackScheduleRangeResult,
    error,
    stream: true,
  }),
  Rpc.make(M.scheduleAdd, {
    payload: QuackScheduleAddInput,
    success: QuackScheduleWriteResult,
    error,
  }),
  Rpc.make(M.scheduleMove, {
    payload: QuackScheduleMoveInput,
    success: QuackScheduleWriteResult,
    error,
  }),
  Rpc.make(M.scheduleUpdate, {
    payload: QuackScheduleUpdateInput,
    success: QuackScheduleWriteResult,
    error,
  }),
  Rpc.make(M.scheduleRemove, {
    payload: QuackScheduleRemoveInput,
    success: QuackScheduleWriteResult,
    error,
  }),
  Rpc.make(M.notesSubscribeIndex, {
    payload: Schema.Struct({}),
    success: QuackNotesIndexEvent,
    error,
    stream: true,
  }),
  Rpc.make(M.notesSubscribeNote, {
    payload: QuackNoteRef,
    success: QuackNoteResult,
    error,
    stream: true,
  }),
  Rpc.make(M.notesWrite, { payload: QuackNoteWriteInput, success: QuackNote, error }),
  Rpc.make(M.notesApply, { payload: QuackNotesApplyInput, success: Schema.Struct({}), error }),
  Rpc.make(M.notesRemove, { payload: QuackNoteRef, success: Schema.Struct({}), error }),
  Rpc.make(M.notesMove, { payload: QuackNoteMoveInput, success: QuackNote, error }),
  Rpc.make(M.notesSearch, { payload: QuackNoteSearchInput, success: QuackNoteSearchResult, error }),
] as const;

/** Writes: clients check them before sending (`CLIENT_GUARDED_RPC_SCOPES`). */
export const QUACK_CLIENT_GUARDED_RPC_SCOPES = {
  [M.paperiCreate]: AuthOrchestrationOperateScope,
  [M.paperiUpdate]: AuthOrchestrationOperateScope,
  [M.paperiRemove]: AuthOrchestrationOperateScope,
  [M.paperiRemember]: AuthOrchestrationOperateScope,
  [M.paperiForget]: AuthOrchestrationOperateScope,
  [M.tasksCreate]: AuthOrchestrationOperateScope,
  [M.tasksUpdate]: AuthOrchestrationOperateScope,
  [M.scheduleAdd]: AuthOrchestrationOperateScope,
  [M.scheduleMove]: AuthOrchestrationOperateScope,
  [M.scheduleUpdate]: AuthOrchestrationOperateScope,
  [M.scheduleRemove]: AuthOrchestrationOperateScope,
  [M.notesWrite]: AuthOrchestrationOperateScope,
  [M.notesApply]: AuthOrchestrationOperateScope,
  [M.notesRemove]: AuthOrchestrationOperateScope,
  [M.notesMove]: AuthOrchestrationOperateScope,
} as const;

/** Every method's scope, for the server's authorization. */
export const QUACK_RPC_SCOPES = {
  ...QUACK_CLIENT_GUARDED_RPC_SCOPES,
  [M.paperiSubscribe]: AuthOrchestrationReadScope,
  [M.paperiSubscribeMemory]: AuthOrchestrationReadScope,
  [M.tasksSubscribe]: AuthOrchestrationReadScope,
  [M.scheduleSubscribe]: AuthOrchestrationReadScope,
  [M.notesSubscribeIndex]: AuthOrchestrationReadScope,
  [M.notesSubscribeNote]: AuthOrchestrationReadScope,
  [M.notesSearch]: AuthOrchestrationReadScope,
} as const;

/** Every method's metrics aggregate (server `RpcInstrumentation`). */
export const QUACK_RPC_AGGREGATES = Object.fromEntries(
  Object.values(M).map((method) => [method, "quack"]),
) as Record<(typeof M)[keyof typeof M], "quack">;
