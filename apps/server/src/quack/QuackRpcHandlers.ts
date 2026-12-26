import type {
  NoteCreateInput,
  NoteMoveInput,
  NoteRef,
  NoteSearchInput,
  NoteUpdateInput,
} from "@t3tools/contracts/quack/notes";
import type {
  PaperoCreateInput,
  PaperoId,
  PaperoMemoryForgetInput,
  PaperoMemoryWriteInput,
  PaperoUpdateInput,
} from "@t3tools/contracts/quack/paperi";
import type {
  QuackScheduleAddInput,
  QuackScheduleMoveInput,
  QuackScheduleRangeInput,
  QuackScheduleRemoveInput,
  QuackScheduleUpdateInput,
  QuackTaskCreateInput,
  QuackTaskListInput,
  QuackTaskEditInput,
} from "@t3tools/contracts/quack/planner";
import { QUACK_WS_METHODS as M } from "@t3tools/contracts/quack/rpc";
import * as Effect from "effect/Effect";

import * as Notes from "./NotesService.ts";
import * as Paperi from "./PaperiService.ts";
import * as Planner from "./PlannerService.ts";

/** Quack's WebSocket handlers, spread into ws.ts's group: each calls one service method. */
export const make = Effect.gen(function* () {
  const paperi = yield* Paperi.PaperiService;
  const planner = yield* Planner.PlannerService;
  const notes = yield* Notes.NotesService;
  // The user reads and writes every note, whatever its visibility to agents.
  const owner = { kind: "user" } as const;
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
    [M.tasksUpdate]: (input: QuackTaskEditInput) => planner.updateTask(input),
    [M.scheduleSubscribe]: (input: QuackScheduleRangeInput) => planner.subscribeSchedule(input),
    [M.scheduleAdd]: (input: QuackScheduleAddInput) => planner.scheduleAdd(input),
    [M.scheduleMove]: (input: QuackScheduleMoveInput) => planner.scheduleMove(input),
    [M.scheduleUpdate]: (input: QuackScheduleUpdateInput) => planner.scheduleUpdate(input),
    [M.scheduleRemove]: (input: QuackScheduleRemoveInput) => planner.scheduleRemove(input),
    [M.notesSubscribe]: (_input: object) => notes.subscribe,
    [M.notesSubscribeNote]: (input: NoteRef) => notes.subscribeNote(input.path),
    [M.notesCreate]: (input: NoteCreateInput) => notes.create(input, owner),
    [M.notesUpdate]: (input: NoteUpdateInput) => notes.update(input, owner),
    [M.notesDelete]: (input: NoteRef) => notes.remove(input.path, owner).pipe(Effect.as({})),
    [M.notesMove]: (input: NoteMoveInput) => notes.move(input, owner),
    [M.notesSearch]: (input: NoteSearchInput) => notes.search(input, owner),
    [M.notesBacklinks]: (input: NoteRef) => notes.backlinks(input.path, owner),
  };
});
