import {
  QUACK_WS_METHODS as M,
  type PaperoCreateInput,
  type PaperoId,
  type PaperoMemoryForgetInput,
  type PaperoMemoryWriteInput,
  type PaperoUpdateInput,
  type QuackScheduleAddInput,
  type QuackScheduleMoveInput,
  type QuackScheduleRangeInput,
  type QuackScheduleRemoveInput,
  type QuackScheduleUpdateInput,
  type QuackTaskCreateInput,
  type QuackTaskListInput,
  type QuackTaskUpdateInput,
} from "@t3tools/contracts";
import * as Effect from "effect/Effect";

import * as Paperi from "./PaperiService.ts";
import * as Planner from "./PlannerService.ts";

/** Quack's WebSocket handlers, spread into ws.ts's group: each calls one service method. */
export const make = Effect.gen(function* () {
  const paperi = yield* Paperi.PaperiService;
  const planner = yield* Planner.PlannerService;
  const user = { createdBy: "user", sourceThreadId: null } as const;
  return {
    [M.paperiSubscribe]: (_input: object) => paperi.subscribe,
    [M.paperiCreate]: (input: PaperoCreateInput) =>
      paperi.create(input, { createdBy: "user", creationSource: "web" }),
    [M.paperiUpdate]: (input: PaperoUpdateInput) => paperi.update(input),
    [M.paperiRemove]: (input: { readonly id: PaperoId }) =>
      paperi.remove(input.id).pipe(Effect.as({})),
    [M.paperiSubscribeMemory]: (input: { readonly id: PaperoId }) =>
      paperi.subscribeMemory(input.id),
    [M.paperiRemember]: (input: PaperoMemoryWriteInput) => paperi.remember(input, "user"),
    [M.paperiForget]: (input: PaperoMemoryForgetInput) =>
      paperi.forget(input, "user").pipe(Effect.as({})),
    [M.tasksSubscribe]: (input: QuackTaskListInput) => planner.subscribeTasks(input),
    [M.tasksCreate]: (input: QuackTaskCreateInput) => planner.createTask(input, user),
    [M.tasksUpdate]: (input: QuackTaskUpdateInput) => planner.updateTask(input),
    [M.scheduleSubscribe]: (input: QuackScheduleRangeInput) => planner.subscribeSchedule(input),
    [M.scheduleAdd]: (input: QuackScheduleAddInput) => planner.scheduleAdd(input),
    [M.scheduleMove]: (input: QuackScheduleMoveInput) => planner.scheduleMove(input),
    [M.scheduleUpdate]: (input: QuackScheduleUpdateInput) => planner.scheduleUpdate(input),
    [M.scheduleRemove]: (input: QuackScheduleRemoveInput) => planner.scheduleRemove(input),
  };
});
