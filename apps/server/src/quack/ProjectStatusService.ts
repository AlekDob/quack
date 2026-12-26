import type { ProjectId, RunId, ThreadId } from "@t3tools/contracts/baseSchemas";
import {
  acceptProjectStatusReply,
  isProjectStatusNote,
  projectStatusPrompt,
  readProjectStatus,
  type ProjectExchange,
} from "@t3tools/shared/projectStatus";
import * as DateTime from "effect/DateTime";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as FiberMap from "effect/FiberMap";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Stream from "effect/Stream";

import * as Orchestrator from "../orchestration-v2/Orchestrator.ts";
import * as ProjectionStore from "../orchestration-v2/ProjectionStore.ts";
import { forkParked } from "../serverActivation.ts";
import * as ServerSettings from "../serverSettings.ts";
import * as TextGeneration from "../textGeneration/TextGeneration.ts";
import * as Notes from "./NotesService.ts";
import * as Paperi from "./PaperiService.ts";

/** Ten turns in a row cost one update: each finished turn restarts the project's wait. */
const SETTLE_WAIT = Duration.minutes(2);
const MAX_THREADS = 3;
const AGENT = { kind: "agent" } as const;
const DAY_ZONE = "Europe/Rome";

/**
 * Rewrites a project's Brain status note once its turns settle; `auto: no` opts out.
 * shortcut: waits live in memory and notes are read on the project's own server, so a restart
 * drops pending updates and a project on another machine than the Quack server is skipped.
 */
export const make = Effect.gen(function* () {
  const orchestrator = yield* Orchestrator.OrchestratorV2;
  const projections = yield* ProjectionStore.ProjectionStoreV2;
  const settings = yield* ServerSettings.ServerSettingsService;
  const notes = yield* Notes.NotesService;
  const paperi = yield* Paperi.PaperiService;
  const textGeneration = yield* TextGeneration.TextGeneration;
  const fileSystem = yield* FileSystem.FileSystem;
  // Per project, the latest finished run of each thread since its last update.
  const pending = new Map<ProjectId, Map<ThreadId, RunId>>();

  const exchangeOf = Effect.fn("ProjectStatusService.exchangeOf")(function* (
    threadId: ThreadId,
    runId: RunId,
  ) {
    const { messages } = yield* projections.getThreadRecords(threadId, ["messages"], {
      messageRunIds: [runId],
    });
    const text = (role: "user" | "assistant") =>
      messages.filter((message) => message.role === role).at(role === "user" ? 0 : -1)?.text ?? "";
    return { request: text("user"), reply: text("assistant") } satisfies ProjectExchange;
  });

  const generate = Effect.fn("ProjectStatusService.generate")(function* (prompt: string) {
    const current = yield* settings.getSettings;
    // Providers run in a working directory; the update must not read a checkout.
    const cwd = yield* fileSystem.makeTempDirectoryScoped({ prefix: "t3-project-status-" });
    // shortcut: borrows the free-form prompt operation of transcript cleanup; give it its own
    // operation if providers ever treat that one specially.
    const generated = yield* textGeneration.generateTranscriptionPostProcessing({
      cwd,
      prompt,
      modelSelection: current.textGenerationModelSelection,
    });
    return generated.transcription;
  }, Effect.scoped);

  const statusNote = Effect.fn("ProjectStatusService.statusNote")(function* (projectId: ProjectId) {
    const list = yield* Stream.runHead(notes.subscribe);
    const summary = Option.getOrUndefined(list)?.notes.find((note) =>
      isProjectStatusNote(note, projectId),
    );
    return summary === undefined ? undefined : yield* notes.get(summary.path, AGENT);
  });

  const update = Effect.fn("ProjectStatusService.update")(function* (
    projectId: ProjectId,
    runs: ReadonlyMap<ThreadId, RunId>,
  ) {
    const note = yield* statusNote(projectId);
    if (note === undefined || !readProjectStatus(note.body).auto) return;
    const exchanges = yield* Effect.forEach([...runs].slice(-MAX_THREADS), ([threadId, runId]) =>
      exchangeOf(threadId, runId),
    );
    const reply = yield* generate(projectStatusPrompt(note.body, exchanges));
    const today = DateTime.formatIsoDate(
      DateTime.setZoneNamedUnsafe(yield* DateTime.now, DAY_ZONE),
    );
    const next = acceptProjectStatusReply(note.body, reply, projectId, today);
    if (next !== null) yield* notes.write(note.path, next, AGENT);
  });

  const flush = (projectId: ProjectId) => {
    const runs = pending.get(projectId);
    pending.delete(projectId);
    return runs === undefined
      ? Effect.void
      : update(projectId, runs).pipe(
          Effect.catchCause((cause) =>
            Effect.logWarning("project status update skipped", { projectId, cause }),
          ),
        );
  };

  const projectOf = Effect.fn("ProjectStatusService.projectOf")(function* (threadId: ThreadId) {
    const thread = yield* projections.findThread(threadId);
    if (thread === null || (yield* paperi.forThread(threadId)) !== undefined) return null;
    return thread.projectId;
  });

  const start = Effect.fn("ProjectStatusService.start")(function* () {
    const waits = yield* FiberMap.make<ProjectId>();
    const scope = yield* Effect.scope;
    const onRunCompleted = (threadId: ThreadId, runId: RunId) =>
      projectOf(threadId).pipe(
        Effect.flatMap((projectId) => {
          if (projectId === null) return Effect.void;
          pending.set(projectId, (pending.get(projectId) ?? new Map()).set(threadId, runId));
          // The update forks out of the wait, so a newer turn never cancels a running update.
          const wait = Effect.sleep(SETTLE_WAIT).pipe(
            Effect.andThen(Effect.forkIn(flush(projectId), scope)),
          );
          return FiberMap.run(waits, projectId, wait).pipe(Effect.asVoid);
        }),
        Effect.catchCause((cause) =>
          Effect.logWarning("project status could not follow a run", { threadId, cause }),
        ),
      );
    yield* forkParked(
      Stream.runForEach(orchestrator.streamDomainEvents, (event) =>
        event.type === "run.updated" && event.payload.status === "completed"
          ? onRunCompleted(event.threadId, event.payload.id)
          : Effect.void,
      ),
    );
  });
  return { start };
});
