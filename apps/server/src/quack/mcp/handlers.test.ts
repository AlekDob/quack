import { expect, it } from "@effect/vitest";
import { EnvironmentId, ProjectId, ProviderInstanceId, ThreadId } from "@t3tools/contracts";
import * as NodeSqliteClient from "@t3tools/shared/nodeSqliteClient";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Stream from "effect/Stream";
import { McpServer } from "effect/ai";

import * as McpHttpServer from "../../mcp/McpHttpServer.ts";
import * as McpInvocationContext from "../../mcp/McpInvocationContext.ts";
import * as McpToolAccess from "../../mcp/McpToolAccess.ts";
import { liveThreadShell } from "../../mcp/McpToolAccess.testkit.ts";
import * as ThreadLaunch from "../../orchestration-v2/ThreadLaunchService.ts";
import * as ThreadManagement from "../../orchestration-v2/ThreadManagementService.ts";
import * as ManagedProjectFolders from "../../project/ManagedProjectFolders.ts";
import * as Notes from "../NotesService.ts";
import * as Paperi from "../PaperiService.ts";
import * as Planner from "../PlannerService.ts";
import * as QuackHandlers from "./handlers.ts";
import { QuackToolkit } from "./tools.ts";

const callerThread = ThreadId.make("thread:caller");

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

const services = Layer.mergeAll(Paperi.layer, Planner.layer).pipe(
  Layer.provideMerge(Notes.layer),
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
