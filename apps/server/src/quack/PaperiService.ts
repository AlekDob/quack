import {
  CommandId,
  PAPERO_MEMORY_LIMIT,
  PaperoId,
  type Papero,
  type PaperoMemory,
  QuackError,
  ThreadId,
  paperoMemoryContext,
  type OrchestrationV2Actor,
  type OrchestrationV2CreationSource,
  type PaperoCreateInput,
  type PaperoListResult,
  type PaperoMemoryForgetInput,
  type PaperoMemoryOwner,
  type PaperoMemoryResult,
  type PaperoMemoryWriteInput,
  type PaperoUpdateInput,
} from "@t3tools/contracts";
import { randomUuidV4 } from "@t3tools/provider-core/server/randomUuid";
import * as Context from "effect/Context";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as PubSub from "effect/PubSub";
import * as Schema from "effect/Schema";
import * as SqlClient from "effect/sql/SqlClient";
import type * as Stream from "effect/Stream";

import * as ThreadLaunch from "../orchestration-v2/ThreadLaunchService.ts";
import * as ManagedProjectFolders from "../project/ManagedProjectFolders.ts";
import { isLocked, paperoFolder } from "./notes/noteAccess.ts";
import { parseFrontmatter } from "./notes/noteText.ts";
import {
  memoryNoteBody,
  memoryPath,
  noteToMemory,
  readPaperoMemory,
  selectFolder,
} from "./notes/paperoNotes.ts";
import * as Notes from "./NotesService.ts";
import { ensureQuackTables } from "./QuackTables.ts";
import { liveRead, selectPaperi } from "./quackQueries.ts";

interface PaperoCreator {
  readonly createdBy: OrchestrationV2Actor;
  readonly creationSource: OrchestrationV2CreationSource;
}

const MEMORY_PAGE_SIZE = 50;

const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/** Every word of the query in the entry's id or text, ignoring case and accents. */
// ponytail: scans at most PAPERO_MEMORY_LIMIT notes in memory; recall searches the vault with FTS5.
export const matchesQuery = (query: string) => {
  const words = fold(query).split(/\s+/).filter(Boolean);
  return (entry: { readonly id: string; readonly text: string }) => {
    const haystack = fold(`${entry.id} ${entry.text}`);
    return words.every((word) => haystack.includes(word));
  };
};

export class PaperiService extends Context.Service<
  PaperiService,
  {
    readonly list: Effect.Effect<PaperoListResult, QuackError>;
    readonly subscribe: Stream.Stream<PaperoListResult, QuackError>;
    /** The Papero whose permanent chat this is, if any. */
    readonly forThread: (threadId: ThreadId) => Effect.Effect<Papero | undefined, QuackError>;
    readonly create: (
      input: PaperoCreateInput,
      creator: PaperoCreator,
    ) => Effect.Effect<Papero, QuackError>;
    readonly update: (input: PaperoUpdateInput) => Effect.Effect<Papero, QuackError>;
    /** Forgets the Papero and its memory notes; its chat stays as an ordinary thread. */
    readonly remove: (id: PaperoId) => Effect.Effect<void, QuackError>;
    readonly memory: (id: PaperoId) => Effect.Effect<PaperoMemoryResult, QuackError>;
    readonly subscribeMemory: (id: PaperoId) => Stream.Stream<PaperoMemoryResult, QuackError>;
    /** One page in the order the turn context selects entries; `inContext` marks the ones it shows. */
    readonly memoryPage: (
      id: PaperoId,
      offset: number,
      query?: string,
    ) => Effect.Effect<
      {
        readonly entries: ReadonlyArray<PaperoMemory & { readonly inContext: boolean }>;
        readonly total: number;
        readonly nextOffset: number | null;
      },
      QuackError
    >;
    readonly remember: (
      input: PaperoMemoryWriteInput,
      author: PaperoMemoryOwner,
    ) => Effect.Effect<PaperoMemory, QuackError>;
    readonly forget: (
      input: PaperoMemoryForgetInput,
      author: PaperoMemoryOwner,
    ) => Effect.Effect<void, QuackError>;
  }
>()("t3/quack/PaperiService") {}

const LOCKED =
  'This memory was written by the user (owner "user"): you cannot change or forget it. Ask the user to change it in the Papero\'s memory settings.';

const fail = (message: string) => new QuackError({ message });
const isQuackError = Schema.is(QuackError);
const storageError = (cause: unknown) =>
  isQuackError(cause)
    ? cause
    : new QuackError({ message: "Quack could not read or save the Papero. Try again.", cause });

const make = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  const launches = yield* ThreadLaunch.ThreadLaunchService;
  const folders = yield* ManagedProjectFolders.ManagedProjectFolders;
  const notes = yield* Notes.NotesService;
  yield* ensureQuackTables();
  const changes = yield* PubSub.sliding<void>(1);
  const notify = PubSub.publish(changes, undefined);
  const nowIso = Effect.map(DateTime.now, DateTime.formatIso);

  const select = (where: string, params: ReadonlyArray<string>) => selectPaperi(sql, where, params);
  const get = Effect.fn("PaperiService.get")(function* (id: PaperoId) {
    const [papero] = yield* select("id = ?", [id]);
    if (papero === undefined) return yield* fail(`Papero ${id} does not exist.`);
    return papero;
  });
  const list = select("1 = 1", []).pipe(
    Effect.map((paperi) => ({ paperi })),
    Effect.mapError(storageError),
  );
  const forThread = Effect.fn("PaperiService.forThread")(function* (threadId: ThreadId) {
    return (yield* select("thread_id = ?", [threadId]))[0];
  }, Effect.mapError(storageError));

  const create = Effect.fn("PaperiService.create")(function* (
    input: PaperoCreateInput,
    creator: PaperoCreator,
  ) {
    const id = PaperoId.make(yield* randomUuidV4);
    const threadId = ThreadId.make(yield* randomUuidV4);
    const projectId =
      input.projectId ??
      (yield* folders.ensureScratchProject.pipe(
        Effect.mapError((cause) => new QuackError({ message: cause.message, cause })),
      )).projectId;
    // The permanent chat: created once, empty, with the Papero's model and modes.
    yield* launches
      .launch({
        commandId: CommandId.make(`quack:papero:${id}`),
        threadId,
        projectId,
        title: input.name,
        titleRenamed: true,
        modelSelection: input.modelSelection,
        runtimeMode: input.runtimeMode,
        interactionMode: input.interactionMode ?? "default",
        workspaceStrategy: { type: "root" },
        ...creator,
      })
      .pipe(Effect.mapError((cause) => new QuackError({ message: cause.message, cause })));
    const at = yield* nowIso;
    yield* sql`INSERT INTO quack_paperi (id, name, instructions, duck, project_id, thread_id,
          created_at, updated_at)
        VALUES (${id}, ${input.name}, ${input.instructions}, ${input.duck ?? null}, ${projectId},
          ${threadId}, ${at}, ${at})`;
    yield* notify;
    return yield* get(id);
  }, Effect.mapError(storageError));

  // Its memory notes live in a folder named after it, so a rename moves them.
  const moveMemoryFolder = Effect.fn("PaperiService.moveMemoryFolder")(function* (
    from: string,
    to: string,
  ) {
    if (from === to) return;
    const moved = yield* selectFolder(sql, from);
    if (moved.length === 0) return;
    yield* notes.apply({
      put: moved.map((note) => ({ ...note, path: to + note.path.slice(from.length) })),
      remove: moved.map((note) => note.path),
    });
  });

  const update = Effect.fn("PaperiService.update")(function* (input: PaperoUpdateInput) {
    const before = yield* get(input.id);
    const after = {
      ...before,
      name: input.name ?? before.name,
      instructions: input.instructions ?? before.instructions,
      duck: input.duck === undefined ? before.duck : input.duck,
      updatedAt: yield* nowIso,
    };
    yield* sql`UPDATE quack_paperi SET name = ${after.name},
          instructions = ${after.instructions}, duck = ${after.duck}, updated_at = ${after.updatedAt}
        WHERE id = ${after.id}`;
    yield* moveMemoryFolder(paperoFolder(before.name), paperoFolder(after.name));
    yield* notify;
    return after;
  }, Effect.mapError(storageError));

  const remove = Effect.fn("PaperiService.remove")(function* (id: PaperoId) {
    const papero = yield* get(id);
    const memory = yield* selectFolder(sql, paperoFolder(papero.name));
    if (memory.length > 0) yield* notes.apply({ put: [], remove: memory.map((note) => note.path) });
    yield* sql.withTransaction(
      Effect.all(
        [
          sql`DELETE FROM quack_papero_context WHERE thread_id = ${papero.threadId}`,
          sql`DELETE FROM quack_paperi WHERE id = ${id}`,
        ],
        { discard: true },
      ),
    );
    yield* notify;
  }, Effect.mapError(storageError));

  const readMemory = Effect.fn("PaperiService.readMemory")(function* (id: PaperoId) {
    return (yield* readPaperoMemory(sql, yield* get(id))).own;
  });
  const memory = Effect.fn("PaperiService.memory")(function* (id: PaperoId) {
    return { entries: yield* readMemory(id) };
  }, Effect.mapError(storageError));

  const memoryPage = Effect.fn("PaperiService.memoryPage")(function* (
    id: PaperoId,
    offset: number,
    query?: string,
  ) {
    const context = paperoMemoryContext(yield* readMemory(id));
    const { selected } = context;
    const entries =
      query === undefined ? context.entries : context.entries.filter(matchesQuery(query));
    const shown = new Set(selected.map((entry) => entry.id));
    const page = entries.slice(offset, offset + MEMORY_PAGE_SIZE);
    const next = offset + page.length;
    return {
      entries: page.map((entry) => ({ ...entry, inContext: shown.has(entry.id) })),
      total: entries.length,
      nextOffset: next < entries.length ? next : null,
    };
  }, Effect.mapError(storageError));

  const memoryNote = Effect.fn("PaperiService.memoryNote")(function* (
    paperoId: PaperoId,
    id: string,
  ) {
    const papero = yield* get(paperoId);
    const path = memoryPath(papero.name, id);
    return { papero, path, note: yield* notes.read(path, "alek") };
  });
  const lockedFor = (author: PaperoMemoryOwner, note: Notes.StoredNote | undefined) =>
    author === "bot" && note !== undefined && isLocked(parseFrontmatter(note.body));

  const remember = Effect.fn("PaperiService.remember")(function* (
    input: PaperoMemoryWriteInput,
    author: PaperoMemoryOwner,
  ) {
    const { papero, path, note } = yield* memoryNote(input.paperoId, input.id);
    if (lockedFor(author, note)) return yield* fail(LOCKED);
    if (note === undefined) {
      const count = (yield* selectFolder(sql, paperoFolder(papero.name))).length;
      if (count >= PAPERO_MEMORY_LIMIT)
        return yield* fail(
          `Memory is full (${PAPERO_MEMORY_LIMIT} entries). Remove an entry first.`,
        );
    }
    const saved = yield* notes.write(path, memoryNoteBody(papero.id, input.text, author), "alek");
    return noteToMemory(saved);
  }, Effect.mapError(storageError));

  const forget = Effect.fn("PaperiService.forget")(function* (
    input: PaperoMemoryForgetInput,
    author: PaperoMemoryOwner,
  ) {
    const { path, note } = yield* memoryNote(input.paperoId, input.id);
    if (note === undefined) return yield* fail(`There is no memory "${input.id}".`);
    if (lockedFor(author, note)) return yield* fail(LOCKED);
    yield* notes.remove(path, "alek");
  }, Effect.mapError(storageError));

  const live = <A>(read: Effect.Effect<A, QuackError>) => liveRead(changes, read);

  return PaperiService.of({
    list,
    subscribe: live(list),
    forThread,
    create,
    update,
    remove,
    memory,
    // Memory is notes: any vault change may touch it.
    subscribeMemory: (id) => liveRead(notes.changes, memory(id)),
    memoryPage,
    remember,
    forget,
  });
});

export const layer = Layer.effect(PaperiService, make);
