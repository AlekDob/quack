import { TurnItemId } from "@t3tools/contracts/baseSchemas";
import type { OrchestrationV2ProjectedTurnItem } from "@t3tools/contracts/orchestrationV2";
import { OrchestratorMcpFailure } from "@t3tools/contracts/orchestratorMcp";
import type { Papero, PaperoId } from "@t3tools/contracts/quack/paperi";
import {
  QuackScheduleAddInput,
  QuackScheduleMoveInput,
  QuackScheduleRangeInput,
  QuackScheduleRemoveInput,
  QuackScheduleUpdateInput,
} from "@t3tools/contracts/quack/planner";
import { QuackError } from "@t3tools/contracts/quack/rpc";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

import * as McpInvocationContext from "../../mcp/McpInvocationContext.ts";
import * as McpToolAccess from "../../mcp/McpToolAccess.ts";
import * as OrchestratorMcpService from "../../mcp/OrchestratorMcpService.ts";
import { loadCaller, unavailable } from "../../mcp/threadAccess.ts";
import * as ProjectService from "../../project/ProjectService.ts";
import * as Notes from "../NotesService.ts";
import * as Paperi from "../PaperiService.ts";
import * as Planner from "../PlannerService.ts";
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

/** A Papero reads notes as itself; any other caller (Claude Code, Coro) as an outside agent. */
const noteReader = Effect.fn("QuackMcp.noteReader")(function* () {
  const scope = yield* McpInvocationContext.McpInvocationContext;
  const threadId = scope.thread?.threadId;
  const paperi = yield* Paperi.PaperiService;
  const papero =
    threadId === undefined
      ? undefined
      : yield* paperi.forThread(threadId).pipe(Effect.mapError(toFailure));
  const reader: Notes.NoteReader =
    papero === undefined ? { kind: "agent" } : { kind: "papero", id: papero.id };
  return reader;
});

/** Runs a notes operation as the calling reader, its failure as a tool failure. */
const withNotes = Effect.fn("QuackMcp.withNotes")(function* <A>(
  run: (
    notes: Notes.NotesService["Service"],
    reader: Notes.NoteReader,
  ) => Effect.Effect<A, QuackError>,
) {
  const notes = yield* Notes.NotesService;
  const reader = yield* noteReader();
  return yield* run(notes, reader).pipe(Effect.mapError(toFailure));
});

const saved = (note: { readonly path: string; readonly title: string }) => ({
  path: note.path,
  title: note.title,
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

// papero_ask composes the MCP thread tools (send, wait, read): they need the caller's MCP scope
// and live in the MCP layer, above PaperiService.
/** One wait, the longest t3_thread_wait allows; a slower Duck answers "working". */
const ANSWER_WAIT_MS = 45_000;

interface PaperoAskInput {
  readonly paperoId: PaperoId;
  readonly message: string;
  readonly mode?: "question" | "handoff" | undefined;
}

const refuse = (message: string) =>
  new OrchestratorMcpFailure({ code: "invalid_request", message });

/** Names the chat and project the message comes from, so the Duck knows who asks. */
function sourceHeader(
  mode: "question" | "handoff",
  chat: string | undefined,
  project: string | undefined,
): string {
  const tail =
    mode === "question"
      ? "Your answer goes back to that chat."
      : "The work is handed over to you; the user follows up here.";
  if (chat === undefined) return `[Message from an agent outside the user's chats. ${tail}]`;
  const where = project === undefined ? "" : ` in project ${JSON.stringify(project)}`;
  return `[Message from the user's chat ${JSON.stringify(chat)}${where}. ${tail}]`;
}

const callerSource = Effect.fn("QuackMcp.paperoAskSource")(function* () {
  const { caller } = yield* loadCaller();
  if (caller === undefined) return { chat: undefined, project: undefined };
  const projects = yield* ProjectService.ProjectService;
  const project = yield* projects.getById(caller.projectId).pipe(
    Effect.map(Option.getOrUndefined),
    Effect.orElseSucceed(() => undefined),
  );
  return { chat: caller.title, project: project?.title };
});

const askPapero = Effect.fn("QuackMcp.askPapero")(function* (input: PaperoAskInput) {
  const scope = yield* McpInvocationContext.McpInvocationContext;
  const paperi = yield* Paperi.PaperiService;
  const service = yield* OrchestratorMcpService.OrchestratorMcpService;
  const { paperi: list } = yield* paperi.list.pipe(Effect.mapError(toFailure));
  const papero = list.find((candidate) => candidate.id === input.paperoId);
  if (papero === undefined)
    return yield* refuse(`There is no Duck ${input.paperoId}. Tell the user it can't be reached.`);
  if (scope.thread?.threadId === papero.threadId)
    return yield* refuse("This is that Duck's own chat: a Duck cannot ask itself.");
  const mode = input.mode ?? "question";
  const source = yield* callerSource();
  const sent = yield* service.sendToThread(scope, {
    threadId: papero.threadId,
    message: `${sourceHeader(mode, source.chat, source.project)}\n\n${input.message}`,
  });
  const answer = {
    paperoName: papero.name,
    threadId: papero.threadId,
    ...(sent.link === undefined ? {} : { link: sent.link }),
  };
  if (mode === "handoff") return { ...answer, status: "sent" };
  const waited = yield* service.waitForThread(scope, {
    threadId: papero.threadId,
    runId: sent.runId,
    timeoutMs: ANSWER_WAIT_MS,
  });
  if (waited.timedOut) return { ...answer, status: "working" };
  const read = yield* service.readThread(scope, {
    threadId: papero.threadId,
    view: "messages",
    limit: 10,
    maxCharsPerItem: 20_000,
  });
  const reply = read.items
    .filter((item) => item.type === "assistant_message" && item.runId === sent.runId)
    .toSorted((left, right) => left.position - right.position)
    .at(-1)?.text;
  return { ...answer, status: waited.status, ...(reply ? { reply } : {}) };
});

export const layer = McpToolAccess.toLayer(QuackToolkit, {
  bot_memory: McpToolAccess.readsAsCaller((input) =>
    Effect.gen(function* () {
      const papero = yield* callingPapero();
      const paperi = yield* Paperi.PaperiService;
      return yield* paperi
        .memoryPage(papero.id, input.offset ?? 0)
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
  // The target is the Duck's chat, found from paperoId; sendToThread checks it against the caller.
  papero_ask: McpToolAccess.writesThreads(() => [], askPapero),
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
  remember: McpToolAccess.writes((input) =>
    withNotes((notes, reader) =>
      Effect.map(notes.remember(input, reader), ({ note, created }) => ({
        ...saved(note),
        created,
      })),
    ),
  ),
  recall: McpToolAccess.reads((input) =>
    withNotes((notes, reader) =>
      notes.search({ query: input.query, tag: input.topic, limit: input.limit }, reader),
    ),
  ),
  read_note: McpToolAccess.reads((input) =>
    withNotes((notes, reader) =>
      notes.get(input.path, reader).pipe(
        Effect.filterOrFail(
          (note) => note !== undefined,
          () => new QuackError({ message: `There is no note at ${input.path}.` }),
        ),
      ),
    ),
  ),
  write_note: McpToolAccess.writes((input) =>
    withNotes((notes, reader) => Effect.map(notes.write(input.path, input.body, reader), saved)),
  ),
  delete_note: McpToolAccess.writes((input) =>
    withNotes((notes, reader) =>
      notes.remove(input.path, reader).pipe(Effect.as({ deleted: input.path })),
    ),
  ),
  move_note: McpToolAccess.writes((input) =>
    withNotes((notes, reader) => Effect.map(notes.move(input, reader), saved)),
  ),
});
