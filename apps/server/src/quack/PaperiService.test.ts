import { assert, it } from "@effect/vitest";
import { ProjectId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import { defaultPaperoDuck, PAPERO_DUCK_IDS } from "@t3tools/contracts/quack/paperi";
import { formatPaperoMention } from "@t3tools/shared/paperoMentions";
import * as NodeSqliteClient from "@t3tools/shared/nodeSqliteClient";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import * as ThreadLaunch from "../orchestration-v2/ThreadLaunchService.ts";
import * as ManagedProjectFolders from "../project/ManagedProjectFolders.ts";
import * as Paperi from "./PaperiService.ts";
import * as PaperoTurnContext from "./PaperoTurnContext.ts";

const launched: Array<ThreadLaunch.ThreadLaunchInput> = [];
const scratchProject = ProjectId.make("project:scratch");

const layer = it.layer(
  Layer.mergeAll(Paperi.layer, PaperoTurnContext.layer).pipe(
    Layer.provide(
      Layer.mergeAll(
        Layer.mock(ThreadLaunch.ThreadLaunchService)({
          launch: (input) =>
            Effect.sync(() => {
              launched.push(input);
              return { threadId: input.threadId!, resumed: false } as never;
            }),
        }),
        Layer.mock(ManagedProjectFolders.ManagedProjectFolders)({
          namedProjectsRoot: "/projects",
          ensureScratchProject: Effect.succeed({ projectId: scratchProject }),
        }),
      ),
    ),
    Layer.provideMerge(NodeSqliteClient.layer({ filename: ":memory:" })),
  ),
);

const modelSelection = { instanceId: ProviderInstanceId.make("claudeAgent"), model: "claude-test" };

const createPapero = Effect.gen(function* () {
  const paperi = yield* Paperi.PaperiService;
  return yield* paperi.create(
    {
      name: "Gigi",
      instructions: "Help with Italian grammar.",
      modelSelection,
      runtimeMode: "full-access",
    },
    { createdBy: "user", creationSource: "web" },
  );
});

layer("PaperiService", (it) => {
  it.effect("creates a Papero with one permanent chat in the No project space", () =>
    Effect.gen(function* () {
      const papero = yield* createPapero;
      const launch = launched.find((input) => input.threadId === papero.threadId);
      assert.strictEqual(launch?.projectId, scratchProject);
      assert.strictEqual(launch?.initialMessage, undefined);
      assert.strictEqual(papero.duck, null);
      const paperi = yield* Paperi.PaperiService;
      assert.strictEqual((yield* paperi.forThread(papero.threadId))?.id, papero.id);
    }),
  );

  it.effect("keeps the user's memories out of the Papero's reach", () =>
    Effect.gen(function* () {
      const paperi = yield* Paperi.PaperiService;
      const papero = yield* createPapero;
      yield* paperi.remember(
        { paperoId: papero.id, id: "name", text: "The user is Alek." },
        "user",
      );
      const change = yield* Effect.flip(
        paperi.remember({ paperoId: papero.id, id: "name", text: "The user is Bob." }, "bot"),
      );
      assert.include(change.message, 'owner "user"');
      const forget = yield* Effect.flip(paperi.forget({ paperoId: papero.id, id: "name" }, "bot"));
      assert.include(forget.message, 'owner "user"');

      yield* paperi.remember(
        { paperoId: papero.id, id: "tone", text: "Prefers short answers." },
        "bot",
      );
      yield* paperi.forget({ paperoId: papero.id, id: "tone" }, "bot");
      const { entries } = yield* paperi.memory(papero.id);
      assert.deepStrictEqual(
        entries.map((entry) => [entry.id, entry.owner]),
        [["name", "user"]],
      );
    }),
  );

  it.effect("sends the context once per conversation and again when memory changes", () =>
    Effect.gen(function* () {
      const paperi = yield* Paperi.PaperiService;
      const context = yield* PaperoTurnContext.PaperoTurnContext;
      const papero = yield* createPapero;
      const turn = (nativeThreadId: string | null) =>
        Effect.gen(function* () {
          const prepared = yield* context.prepare({
            threadId: papero.threadId,
            nativeThreadId,
            text: "",
          });
          yield* prepared.delivered;
          return prepared.text;
        });

      const first = yield* turn("native-1");
      assert.include(first, "You are Gigi");
      assert.include(first, "Help with Italian grammar.");
      assert.strictEqual(yield* turn("native-1"), "");
      // A new native conversation has none of it.
      assert.include(yield* turn("native-2"), "You are Gigi");
      yield* paperi.remember({ paperoId: papero.id, id: "city", text: "Lives in Bari." }, "bot");
      assert.include(yield* turn("native-2"), "Lives in Bari.");
      assert.include(yield* turn(null), "You are Gigi");
    }),
  );

  it.effect("adds nothing to chats that are not a Papero's", () =>
    Effect.gen(function* () {
      const context = yield* PaperoTurnContext.PaperoTurnContext;
      const prepared = yield* context.prepare({
        threadId: ThreadId.make("thread:plain"),
        nativeThreadId: "native",
        text: "hello",
      });
      assert.strictEqual(prepared.text, "");
    }),
  );

  it.effect("tells any chat how to ask a Duck its message mentions", () =>
    Effect.gen(function* () {
      const context = yield* PaperoTurnContext.PaperoTurnContext;
      const papero = yield* createPapero;
      const prepared = yield* context.prepare({
        threadId: ThreadId.make("thread:plain"),
        nativeThreadId: "native",
        text: `${formatPaperoMention(papero)} check this`,
      });
      assert.include(prepared.text, "<quack_context>");
      assert.include(prepared.text, `call papero_ask with paperoId "${papero.id}"`);
    }),
  );
});

it("derives a stable duck for a Papero that never picked one", () => {
  const duck = defaultPaperoDuck("papero-1");
  assert.strictEqual(defaultPaperoDuck("papero-1"), duck);
  assert.isTrue((PAPERO_DUCK_IDS as ReadonlyArray<string>).includes(duck));
});
