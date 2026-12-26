import { expect, it } from "@effect/vitest";
import {
  EnvironmentId,
  MessageId,
  ProjectId,
  RunId,
  ThreadId,
} from "@t3tools/contracts/baseSchemas";
import { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import * as NodeSqliteClient from "@t3tools/shared/nodeSqliteClient";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Stream from "effect/Stream";
import { McpServer } from "effect/ai";

import * as McpHttpServer from "../../mcp/McpHttpServer.ts";
import * as McpInvocationContext from "../../mcp/McpInvocationContext.ts";
import * as McpToolAccess from "../../mcp/McpToolAccess.ts";
import * as OrchestratorMcpService from "../../mcp/OrchestratorMcpService.ts";
import { liveThreadShell } from "../../mcp/McpToolAccess.testkit.ts";
import * as ThreadLaunch from "../../orchestration-v2/ThreadLaunchService.ts";
import * as ThreadManagement from "../../orchestration-v2/ThreadManagementService.ts";
import * as ManagedProjectFolders from "../../project/ManagedProjectFolders.ts";
import * as ProjectService from "../../project/ProjectService.ts";
import * as Notes from "../NotesService.ts";
import * as Paperi from "../PaperiService.ts";
import * as Planner from "../PlannerService.ts";
import * as QuackHandlers from "./handlers.ts";
import { QuackToolkit } from "./tools.ts";

const callerThread = ThreadId.make("thread:caller");
const askRun = RunId.make("run:ask");
const sentMessages: Array<string> = [];

const invocation = (threadId: ThreadId) =>
  Layer.succeed(McpInvocationContext.McpInvocationContext, {
    environmentId: EnvironmentId.make("environment:quack"),
    requestNamespace: "provider:quack",
    thread: {
      threadId,
      providerSessionId: "provider:quack",
      providerInstanceId: ProviderInstanceId.make("codex"),
    },
    client: undefined,
    capabilities: new Set(["orchestration" as const]),
    issuedAt: 0,
  });

const services = Layer.mergeAll(Paperi.layer, Planner.layer, Notes.layer).pipe(
  Layer.provideMerge(
    Layer.mergeAll(
      Layer.mock(ThreadLaunch.ThreadLaunchService)({
        launch: (input) => Effect.succeed({ threadId: input.threadId!, resumed: false } as never),
      }),
      Layer.mock(ManagedProjectFolders.ManagedProjectFolders)({
        namedProjectsRoot: "/projects",
        ensureScratchProject: Effect.succeed({ projectId: ProjectId.make("project:scratch") }),
      }),
      Layer.mock(ThreadManagement.ThreadManagementService)({
        getThreadShell: (threadId) => Effect.succeed(liveThreadShell(threadId)),
      }),
      Layer.mock(ProjectService.ProjectService)({
        getById: () => Effect.succeedNone,
      }),
      Layer.mock(OrchestratorMcpService.OrchestratorMcpService)({
        sendToThread: (_scope, input) =>
          Effect.sync(() => {
            sentMessages.push(input.message);
            return {
              threadId: input.threadId,
              messageId: MessageId.make("message:ask"),
              runId: askRun,
              status: "running",
              delivery: "started",
            };
          }),
        waitForThread: (_scope, input) =>
          Effect.succeed({
            threadId: input.threadId,
            runId: askRun,
            status: "completed",
            timedOut: false,
          }),
        readThread: () =>
          Effect.succeed({
            items: [
              { type: "assistant_message", runId: askRun, position: 3, text: "Three titles." },
            ],
          } as never),
      }),
    ),
  ),
  Layer.provideMerge(NodeSqliteClient.layer({ filename: ":memory:" })),
);

it.effect("Papero tools work only in a Papero's chat, and tasks record their author", () =>
  Effect.gen(function* () {
    const toolkit = yield* QuackToolkit;
    const call = <Name extends keyof typeof QuackToolkit.tools>(
      name: Name,
      params: Parameters<typeof toolkit.handle<Name>>[1],
      threadId: ThreadId,
    ) =>
      toolkit.handle(name, params).pipe(
        Stream.unwrap,
        Stream.runCollect,
        Effect.map((parts) => parts.at(-1)?.result),
        Effect.provide(invocation(threadId)),
      );

    expect(yield* call("bot_memory", {}, callerThread)).toMatchObject({
      code: "invalid_request",
      message: "This tool works only in a Papero's own chat.",
    });

    const created = yield* call(
      "bot_create",
      { name: "Gigi", instructions: "Plans my week." },
      callerThread,
    );
    expect(created).toMatchObject({ name: "Gigi", projectId: "project:scratch" });
    const paperoThread = ThreadId.make((created as { threadId: string }).threadId);

    expect(
      yield* call("bot_remember", { id: "city", text: "Lives in Bari." }, paperoThread),
    ).toMatchObject({ id: "city", owner: "bot" });
    expect(yield* call("bot_memory", {}, paperoThread)).toMatchObject({
      total: 1,
      entries: [{ id: "city", inContext: true }],
    });

    const task = yield* call("task_create", { title: "Book the dentist" }, paperoThread);
    expect(task).toMatchObject({
      createdBy: (created as { id: string }).id,
      sourceThreadId: paperoThread,
    });
    expect(yield* call("task_schedule", { action: "add" }, callerThread)).toMatchObject({
      code: "invalid_request",
    });
  }).pipe(
    Effect.provide(
      McpToolAccess.HandlersLayer.layer(QuackHandlers.layer).pipe(
        Layer.provideMerge(services),
        Layer.provideMerge(invocation(callerThread)),
      ),
    ),
  ),
);

it.effect("papero_ask sends to the Duck's chat and returns its answer", () =>
  Effect.gen(function* () {
    const toolkit = yield* QuackToolkit;
    const call = (params: Parameters<typeof toolkit.handle<"papero_ask">>[1], threadId: ThreadId) =>
      toolkit.handle("papero_ask", params).pipe(
        Stream.unwrap,
        Stream.runCollect,
        Effect.map((parts) => parts.at(-1)?.result),
        Effect.provide(invocation(threadId)),
      );
    const paperi = yield* Paperi.PaperiService;
    const mila = yield* paperi.create(
      {
        name: "Mila",
        instructions: "Writes posts.",
        modelSelection: { instanceId: ProviderInstanceId.make("codex"), model: "gpt-5" },
        runtimeMode: "full-access",
      },
      { createdBy: "user", creationSource: "web" },
    );

    expect(
      yield* call({ paperoId: "missing" as never, message: "Hi" }, callerThread),
    ).toMatchObject({ code: "invalid_request" });
    expect(yield* call({ paperoId: mila.id, message: "Hi" }, mila.threadId)).toMatchObject({
      code: "invalid_request",
    });
    expect(sentMessages).toEqual([]);

    expect(
      yield* call({ paperoId: mila.id, message: "Make 5 images", mode: "handoff" }, callerThread),
    ).toEqual({ paperoName: "Mila", threadId: mila.threadId, status: "sent" });
    expect(sentMessages[0]).toContain(`chat "${callerThread}"`);
    expect(sentMessages[0]).toMatch(/Make 5 images$/);

    expect(yield* call({ paperoId: mila.id, message: "Three titles?" }, callerThread)).toEqual({
      paperoName: "Mila",
      threadId: mila.threadId,
      status: "completed",
      reply: "Three titles.",
    });
  }).pipe(
    Effect.provide(
      McpToolAccess.HandlersLayer.layer(QuackHandlers.layer).pipe(
        Layer.provideMerge(services),
        Layer.provideMerge(invocation(callerThread)),
      ),
    ),
  ),
);

it.effect("registers every Quack tool with an advertised schema", () =>
  Effect.gen(function* () {
    const mcp = yield* McpServer.McpServer;
    const names = mcp.tools.map(({ tool }) => tool.name);
    expect(names.toSorted()).toEqual(Object.keys(QuackToolkit.tools).toSorted());
    expect(mcp.tools.every(({ tool }) => tool.inputSchema.type === "object")).toBe(true);
  }).pipe(
    Effect.provide(
      McpHttpServer.toolkitRegistration(QuackToolkit, QuackHandlers.layer).pipe(
        Layer.provideMerge(McpHttpServer.layerInProcessMcpServer),
        Layer.provide(Layer.mergeAll(services, invocation(callerThread))),
      ),
    ),
  ),
);
