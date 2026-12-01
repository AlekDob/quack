import {
  OrchestratorMcpFailure,
  QuackScheduleAddInput,
  QuackScheduleMoveInput,
  QuackScheduleRangeInput,
  QuackScheduleRemoveInput,
  QuackScheduleUpdateInput,
  TurnItemId,
  type OrchestrationV2ProjectedTurnItem,
  type Papero,
  type QuackError,
} from "@t3tools/contracts";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";

import * as McpInvocationContext from "../../mcp/McpInvocationContext.ts";
import * as McpToolAccess from "../../mcp/McpToolAccess.ts";
import { loadCaller, unavailable } from "../../mcp/threadAccess.ts";
import * as Paperi from "../PaperiService.ts";
import * as Planner from "../PlannerService.ts";
import { notesHandlers } from "./notesHandlers.ts";
import { QuackToolkit, TaskScheduleParameters } from "./tools.ts";

const HISTORY_PAGE = 10;
const HISTORY_TEXT_LIMIT = 2000;

// A storage failure carries its cause; anything else is the caller's input.
const toFailure = (error: QuackError) =>
  new OrchestratorMcpFailure({
    code: error.cause === undefined ? "invalid_request" : "orchestration_error",
    message: error.message,
  });

const withLink = Effect.fn("QuackMcp.withLink")(function* (papero: Papero) {
  const scope = yield* McpInvocationContext.McpInvocationContext;
  return {
    ...papero,
    link: McpInvocationContext.threadLinkFor(scope, papero.threadId, papero.name),
  };
});

/** The Papero whose permanent chat calls the tool; refused anywhere else. */
const callingPapero = Effect.fn("QuackMcp.callingPapero")(function* () {
  const scope = yield* McpInvocationContext.McpInvocationContext;
  const paperi = yield* Paperi.PaperiService;
  const threadId = scope.thread?.threadId;
  const papero =
    threadId === undefined
      ? undefined
      : yield* paperi.forThread(threadId).pipe(Effect.mapError(toFailure));
  if (papero === undefined)
    return yield* new OrchestratorMcpFailure({
      code: "invalid_request",
      message: "This tool works only in a Papero's own chat.",
    });
  return papero;
});

const historyMessage = ({ item }: OrchestrationV2ProjectedTurnItem) =>
  (item.type === "user_message" || item.type === "assistant_message") && item.text !== ""
    ? [
        {
          role: item.type === "user_message" ? ("user" as const) : ("assistant" as const),
          text: item.text.slice(0, HISTORY_TEXT_LIMIT),
        },
      ]
    : [];

const decodeAction = <S extends Schema.Top & { readonly DecodingServices: never }>(
  schema: S,
  action: string,
  input: object,
) =>
  // @effect-diagnostics-next-line preferTypedSchemaDecoder:off -- one loose tool input, checked per action.
  Schema.decodeUnknownEffect(schema)(input).pipe(
    Effect.mapError(
      (error) =>
        new OrchestratorMcpFailure({
          code: "invalid_request",
          message: `task_schedule ${action}: ${error.message}`,
        }),
    ),
  );

/** One calendar action, its input checked against the matching contract. */
const schedule = Effect.fn("QuackMcp.schedule")(function* ({
  action,
  ...input
}: typeof TaskScheduleParameters.Type) {
  const planner = yield* Planner.PlannerService;
  const run = <A>(effect: Effect.Effect<A, QuackError>) => effect.pipe(Effect.mapError(toFailure));
  switch (action) {
    case "get":
      return yield* run(
        planner.scheduleRange(yield* decodeAction(QuackScheduleRangeInput, action, input)),
      );
    case "add":
      return yield* run(
        planner.scheduleAdd(yield* decodeAction(QuackScheduleAddInput, action, input)),
      );
    case "move":
      return yield* run(
        planner.scheduleMove(yield* decodeAction(QuackScheduleMoveInput, action, input)),
      );
    case "update":
      return yield* run(
        planner.scheduleUpdate(yield* decodeAction(QuackScheduleUpdateInput, action, input)),
      );
    case "remove":
      return yield* run(
        planner.scheduleRemove(yield* decodeAction(QuackScheduleRemoveInput, action, input)),
      );
  }
});

export const layer = McpToolAccess.toLayer(QuackToolkit, {
  ...notesHandlers,
  bot_memory: McpToolAccess.readsAsCaller((input) =>
    Effect.gen(function* () {
      const papero = yield* callingPapero();
      const paperi = yield* Paperi.PaperiService;
      return yield* paperi
        .memoryPage(papero.id, input.offset ?? 0, input.query)
        .pipe(Effect.mapError(toFailure));
    }),
  ),
  bot_remember: McpToolAccess.actsAsCaller((input) =>
    Effect.gen(function* () {
      const papero = yield* callingPapero();
      const paperi = yield* Paperi.PaperiService;
      return yield* paperi
        .remember({ paperoId: papero.id, id: input.id, text: input.text }, "bot")
        .pipe(Effect.mapError(toFailure));
    }),
  ),
  bot_forget: McpToolAccess.actsAsCaller((input) =>
    Effect.gen(function* () {
      const papero = yield* callingPapero();
      const paperi = yield* Paperi.PaperiService;
      yield* paperi
        .forget({ paperoId: papero.id, id: input.id }, "bot")
        .pipe(Effect.mapError(toFailure));
      return { forgotten: input.id };
    }),
  ),
  bot_history_search: McpToolAccess.readsAsCaller((input) =>
    Effect.gen(function* () {
      const papero = yield* callingPapero();
      const { threads } = yield* loadCaller();
      const found = yield* threads
        .searchThread({
          threadId: papero.threadId,
          query: input.query,
          ...(input.index === undefined ? {} : { index: input.index }),
        })
        .pipe(Effect.mapError(unavailable));
      const page =
        found.match === null
          ? null
          : yield* threads
              .getTimelinePage(papero.threadId, {
                itemId: TurnItemId.make(found.match.entryId),
                view: "messages",
                limit: HISTORY_PAGE,
              })
              .pipe(Effect.mapError(unavailable));
      return {
        totalMatches: found.totalMatches,
        activeIndex: found.activeIndex,
        messages: page?.items.flatMap(historyMessage) ?? [],
      };
    }),
  ),
  bot_list: McpToolAccess.reads((input) =>
    Effect.gen(function* () {
      const paperi = yield* Paperi.PaperiService;
      const { paperi: list } = yield* paperi.list.pipe(Effect.mapError(toFailure));
      const shown = list.filter(
        (papero) => input.projectId === undefined || papero.projectId === input.projectId,
      );
      return { paperi: yield* Effect.forEach(shown, withLink) };
    }),
  ),
  bot_create: McpToolAccess.startsThreads(
    (input) => ({ runtimeMode: input.runtimeMode, interactionMode: input.interactionMode }),
    (input, modes) =>
      Effect.gen(function* () {
        const { caller } = yield* loadCaller();
        const modelSelection = input.modelSelection ?? caller?.modelSelection;
        if (modelSelection === undefined)
          return yield* new OrchestratorMcpFailure({
            code: "invalid_request",
            message: "Pass modelSelection. orchestrator_capabilities lists providers and models.",
          });
        const paperi = yield* Paperi.PaperiService;
        const papero = yield* paperi
          .create(
            {
              ...input,
              modelSelection,
              runtimeMode: modes.runtimeMode,
              interactionMode: modes.interactionMode,
            },
            { createdBy: "agent", creationSource: "mcp" },
          )
          .pipe(Effect.mapError(toFailure));
        return yield* withLink(papero);
      }),
    { refused: "create a Papero in this environment" },
  ),
  bot_update: McpToolAccess.writes((input) =>
    Effect.flatMap(Paperi.PaperiService, (paperi) =>
      paperi.update(input).pipe(Effect.mapError(toFailure)),
    ),
  ),
  task_list: McpToolAccess.reads((input) =>
    Effect.flatMap(Planner.PlannerService, (planner) =>
      planner.listTasks(input).pipe(Effect.mapError(toFailure)),
    ),
  ),
  task_create: McpToolAccess.writes((input) =>
    Effect.gen(function* () {
      const scope = yield* McpInvocationContext.McpInvocationContext;
      const threadId = scope.thread?.threadId ?? null;
      const paperi = yield* Paperi.PaperiService;
      const papero =
        threadId === null
          ? undefined
          : yield* paperi.forThread(threadId).pipe(Effect.mapError(toFailure));
      const planner = yield* Planner.PlannerService;
      return yield* planner
        .createTask(input, { createdBy: papero?.id ?? "agent", sourceThreadId: threadId })
        .pipe(Effect.mapError(toFailure));
    }),
  ),
  task_update: McpToolAccess.writes((input) =>
    Effect.flatMap(Planner.PlannerService, (planner) =>
      planner.updateTask(input).pipe(Effect.mapError(toFailure)),
    ),
  ),
  task_schedule: McpToolAccess.either(
    (input) => input.action === "get",
    McpToolAccess.reads((input) => schedule(input)),
    McpToolAccess.writes((input) => schedule(input)),
  ),
});
