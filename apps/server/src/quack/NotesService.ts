import {
  noteLinkLines,
  noteTitleFromPath,
  renameNoteLinks,
  type Note,
  type NoteBacklinksResult,
  type NoteCreateInput,
  type NoteListResult,
  type NoteMoveInput,
  type NoteRememberInput,
  type NoteResult,
  type NoteSearchInput,
  type NoteSearchResult,
  type NoteUpdateInput,
  type NoteVisibility,
} from "@t3tools/contracts/quack/notes";
import type { PaperoId } from "@t3tools/contracts/quack/paperi";
import { QuackError } from "@t3tools/contracts/quack/rpc";
import { randomUuidV4 } from "@t3tools/provider-core/server/randomUuid";
import * as Context from "effect/Context";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as PubSub from "effect/PubSub";
import * as Schema from "effect/Schema";
import * as SqlClient from "effect/sql/SqlClient";
import type * as Stream from "effect/Stream";

import {
  appendBlock,
  indexNote,
  searchNotes,
  selectLinking,
  selectNote,
  selectSummaries,
  setNoteAgents,
  unindexNote,
  type NoteReader,
} from "./notesQueries.ts";
import { importLegacyNotes } from "./importLegacyNotes.ts";
import { LinkPreview } from "./linkPreview.ts";
import { QuackChanges, layer as QuackChangesLayer } from "./QuackChanges.ts";
import { ensureQuackTables } from "./QuackTables.ts";
import {
  moveTaskOrigins,
  reconcileTaskNotes,
  releaseTaskNote,
  syncNoteTasks,
} from "./tasks/noteTaskSync.ts";
import { liveRead } from "./quackQueries.ts";

export type { NoteReader } from "./notesQueries.ts";

export class NotesService extends Context.Service<
  NotesService,
  {
    /** The user's whole vault, without bodies. */
    readonly subscribe: Stream.Stream<NoteListResult, QuackError>;
    readonly subscribeNote: (path: string) => Stream.Stream<NoteResult, QuackError>;
    readonly get: (path: string, reader: NoteReader) => Effect.Effect<Note | undefined, QuackError>;
    readonly create: (
      input: NoteCreateInput,
      reader: NoteReader,
    ) => Effect.Effect<Note, QuackError>;
    readonly update: (
      input: NoteUpdateInput,
      reader: NoteReader,
    ) => Effect.Effect<Note, QuackError>;
    /** Creates the note or replaces its body; its visibility stays. */
    readonly write: (
      path: string,
      body: string,
      reader: NoteReader,
    ) => Effect.Effect<Note, QuackError>;
    readonly remove: (path: string, reader: NoteReader) => Effect.Effect<void, QuackError>;
    /** Moves or renames a note; when its title changes, [[links]] in other notes follow. */
    readonly move: (input: NoteMoveInput, reader: NoteReader) => Effect.Effect<Note, QuackError>;
    readonly search: (
      input: NoteSearchInput,
      reader: NoteReader,
    ) => Effect.Effect<NoteSearchResult, QuackError>;
    readonly backlinks: (
      path: string,
      reader: NoteReader,
    ) => Effect.Effect<NoteBacklinksResult, QuackError>;
    /** Saves an agent memory in Inbox/ and links it in today's daily page. */
    readonly remember: (
      input: NoteRememberInput,
      reader: NoteReader,
    ) => Effect.Effect<{ readonly note: Note; readonly created: boolean }, QuackError>;
  }
>()("t3/quack/NotesService") {}

const USER: NoteReader = { kind: "user" };
// Daily pages follow Alek's day, not the server's UTC one.
const DAY_ZONE = "Europe/Rome";
const SEARCH_LIMIT = 20;

const fail = (message: string) => new QuackError({ message });
const isQuackError = Schema.is(QuackError);
const storageError = (cause: unknown) =>
  isQuackError(cause)
    ? cause
    : new QuackError({ message: "Quack could not read or save the note. Try again.", cause });

interface Access {
  readonly visibility: NoteVisibility;
  readonly visibleTo: ReadonlyArray<PaperoId>;
}

/** The user's notes and outside agents' are for every agent; a Papero's are only its own. */
const defaultAccess = (reader: NoteReader): Access =>
  reader.kind === "papero"
    ? { visibility: "some", visibleTo: [reader.id] }
    : { visibility: "all", visibleTo: [] };

const authorOf = (reader: NoteReader) => (reader.kind === "papero" ? reader.id : reader.kind);

const withoutId = ({ id: _id, ...note }: Note & { readonly id: string }): Note => note;

const safeFileName = (title: string) =>
  title
    .replace(/[\\/:*?"<>|#[\]^]/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^\.+/, "")
    .trim()
    .slice(0, 120) || "Memory";

/** Markdown for a memory: frontmatter (url, source, tags) and the body as blocks. */
const memoryBody = (input: NoteRememberInput, image: string | null) => {
  const tags = input.tags ?? [];
  const props = [
    ...(input.url === undefined ? [] : [`url: ${input.url}`]),
    ...(image === null ? [] : [`image: ${image}`]),
    "fonte: agente",
    ...(tags.length === 0 ? [] : ["tags:", ...tags.map((tag) => `  - ${tag}`)]),
  ];
  const blocks = (input.body ?? input.url ?? "")
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => (/^\s*([-*+]|#)/.test(line) ? line : `- ${line}`));
  return ["---", ...props, "---", ...(blocks.length === 0 ? ["- "] : blocks), ""].join("\n");
};

const make = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  const preview = yield* LinkPreview;
  yield* ensureQuackTables();
  yield* importLegacyNotes(sql);
  // A sync problem must not keep Brain from starting: the next start tries again.
  yield* sql
    .withTransaction(reconcileTaskNotes(sql))
    .pipe(Effect.catchCause((cause) => Effect.logWarning("Task notes not reconciled", { cause })));
  const { notes: changes, tasks: taskChanges } = yield* QuackChanges;
  const notify = PubSub.publish(changes, undefined);
  /** Tasks are notes: a write that changed a task refreshes the planner too. */
  const notifyTasks = (changed: boolean) =>
    changed ? PubSub.publish(taskChanges, undefined) : Effect.void;
  const nowIso = Effect.map(DateTime.now, DateTime.formatIso);

  const find = (path: string, reader: NoteReader) => selectNote(sql, reader, path);
  const found = Effect.fn("NotesService.found")(function* (path: string, reader: NoteReader) {
    const note = yield* find(path, reader);
    if (note === undefined) return yield* fail(`There is no note at ${path}.`);
    return note;
  });
  const taken = (path: string) =>
    sql<{ readonly id: string }>`SELECT id FROM quack_notes WHERE path = ${path}`.pipe(
      Effect.map((rows) => rows.length > 0),
    );
  const get = Effect.fn("NotesService.get")(function* (path: string, reader: NoteReader) {
    const note = yield* find(path, reader);
    return note === undefined ? undefined : withoutId(note);
  }, Effect.mapError(storageError));

  const insert = Effect.fn("NotesService.insert")(function* (
    note: { readonly path: string; readonly body: string; readonly author: string } & Access,
  ) {
    if (yield* taken(note.path)) return yield* fail(`A note already exists at ${note.path}.`);
    const id = yield* randomUuidV4;
    const at = yield* nowIso;
    const tasksChanged = yield* sql.withTransaction(
      Effect.gen(function* () {
        yield* sql`INSERT INTO quack_notes (id, path, title, body, visibility, author, created_at,
            updated_at)
          VALUES (${id}, ${note.path}, ${noteTitleFromPath(note.path)}, ${note.body},
            ${note.visibility}, ${note.author}, ${at}, ${at})`;
        yield* setNoteAgents(sql, id, note.visibility === "some" ? note.visibleTo : []);
        yield* indexNote(sql, { id, path: note.path, body: note.body });
        return yield* syncNoteTasks(sql, { id, path: note.path, body: note.body, at }, undefined);
      }),
    );
    yield* notify;
    yield* notifyTasks(tasksChanged);
  });

  /** Saves a body inside the caller's transaction; true when it changed a task. */
  const saveBody = Effect.fn("NotesService.saveBody")(function* (
    note: { readonly id: string; readonly path: string; readonly body: string },
    previousBody: string,
  ) {
    const at = yield* nowIso;
    yield* sql`UPDATE quack_notes SET body = ${note.body}, updated_at = ${at}
      WHERE id = ${note.id}`;
    yield* indexNote(sql, note);
    return yield* syncNoteTasks(sql, { ...note, at }, previousBody);
  });

  const create = Effect.fn("NotesService.create")(function* (
    input: NoteCreateInput,
    reader: NoteReader,
  ) {
    const access =
      input.visibility === undefined
        ? defaultAccess(reader)
        : { visibility: input.visibility, visibleTo: input.visibleTo ?? [] };
    const body = input.body ?? "- \n";
    yield* insert({ path: input.path, body, author: authorOf(reader), ...access });
    return withoutId(yield* found(input.path, USER));
  }, Effect.mapError(storageError));

  const update = Effect.fn("NotesService.update")(function* (
    input: NoteUpdateInput,
    reader: NoteReader,
  ) {
    const before = yield* found(input.path, reader);
    const visibility = input.visibility ?? before.visibility;
    const tasksChanged = yield* sql.withTransaction(
      Effect.gen(function* () {
        const changed =
          input.body !== undefined &&
          (yield* saveBody({ ...before, body: input.body }, before.body));
        if (input.visibility === undefined && input.visibleTo === undefined) return changed;
        yield* sql`UPDATE quack_notes SET visibility = ${visibility} WHERE id = ${before.id}`;
        const agents = input.visibleTo ?? before.visibleTo;
        yield* setNoteAgents(sql, before.id, visibility === "some" ? agents : []);
        return changed;
      }),
    );
    yield* notify;
    yield* notifyTasks(tasksChanged);
    return withoutId(yield* found(before.path, USER));
  }, Effect.mapError(storageError));

  const write = Effect.fn("NotesService.write")(function* (
    path: string,
    body: string,
    reader: NoteReader,
  ) {
    if ((yield* find(path, reader)) !== undefined) return yield* update({ path, body }, reader);
    if (yield* taken(path)) return yield* fail(`You cannot write the note at ${path}.`);
    return yield* create({ path, body }, reader);
  }, Effect.mapError(storageError));

  const remove = Effect.fn("NotesService.remove")(function* (path: string, reader: NoteReader) {
    const note = yield* found(path, reader);
    const at = yield* nowIso;
    const tasksChanged = yield* sql.withTransaction(
      Effect.gen(function* () {
        yield* sql`DELETE FROM quack_notes WHERE id = ${note.id}`;
        yield* setNoteAgents(sql, note.id, []);
        yield* unindexNote(sql, note.id);
        return yield* releaseTaskNote(sql, note.path, at);
      }),
    );
    yield* notify;
    yield* notifyTasks(tasksChanged);
  }, Effect.mapError(storageError));

  /** Every other note linking `from` now links `to`, whoever may see it, so no link breaks. */
  const relink = Effect.fn("NotesService.relink")(function* (
    noteId: string,
    from: string,
    to: string,
  ) {
    for (const other of yield* selectLinking(sql, USER, from)) {
      if (other.id === noteId) continue;
      yield* saveBody({ ...other, body: renameNoteLinks(other.body, from, to) }, other.body);
    }
  });

  const move = Effect.fn("NotesService.move")(function* (input: NoteMoveInput, reader: NoteReader) {
    const note = yield* found(input.from, reader);
    if (input.to.toLowerCase() !== note.path.toLowerCase() && (yield* taken(input.to)))
      return yield* fail(`A note already exists at ${input.to}.`);
    const title = noteTitleFromPath(input.to);
    const body = renameNoteLinks(note.body, note.title, title);
    const tasksChanged = yield* sql.withTransaction(
      Effect.gen(function* () {
        yield* sql`UPDATE quack_notes SET path = ${input.to}, title = ${title} WHERE id = ${note.id}`;
        const changed = yield* saveBody({ id: note.id, path: input.to, body }, note.body);
        yield* moveTaskOrigins(sql, note.path, input.to, yield* nowIso);
        if (title !== note.title) yield* relink(note.id, note.title, title);
        return changed;
      }),
    );
    yield* notify;
    yield* notifyTasks(tasksChanged);
    return withoutId(yield* found(input.to, USER));
  }, Effect.mapError(storageError));

  const search = Effect.fn("NotesService.search")(function* (
    input: NoteSearchInput,
    reader: NoteReader,
  ) {
    const hits = yield* searchNotes(sql, reader, {
      query: input.query ?? "",
      tag: input.tag,
      limit: input.limit ?? SEARCH_LIMIT,
    });
    return { hits };
  }, Effect.mapError(storageError));

  const backlinks = Effect.fn("NotesService.backlinks")(function* (
    path: string,
    reader: NoteReader,
  ) {
    const note = yield* found(path, reader);
    const linking = yield* selectLinking(sql, reader, note.title);
    return {
      backlinks: linking
        .filter((other) => other.id !== note.id)
        .map((other) => ({
          path: other.path,
          title: other.title,
          lines: noteLinkLines(other.body, note.title),
        })),
    };
  }, Effect.mapError(storageError));

  const freePath = Effect.fn("NotesService.freePath")(function* (base: string) {
    for (let index = 1; ; index++) {
      const path = index === 1 ? `${base}.md` : `${base} ${index}.md`;
      if (!(yield* taken(path))) return path;
    }
  });

  const linkInDaily = Effect.fn("NotesService.linkInDaily")(function* (title: string) {
    const day = DateTime.formatIsoDate(DateTime.setZoneNamedUnsafe(yield* DateTime.now, DAY_ZONE));
    const path = `Daily/${day}.md`;
    const daily = yield* find(path, USER);
    const block = `- [[${title}]]`;
    if (daily !== undefined)
      return yield* saveBody({ ...daily, body: appendBlock(daily.body, block) }, daily.body);
    yield* insert({ path, body: `# ${day}\n\n${block}\n`, author: "user", ...defaultAccess(USER) });
  });

  /** The memory already saved for `url` that `reader` may see. */
  const sameUrl = Effect.fn("NotesService.sameUrl")(function* (url: string, reader: NoteReader) {
    const [row] = yield* sql<{ readonly path: string }>`SELECT path FROM quack_notes
      WHERE instr(body, ${`\nurl: ${url}\n`}) > 0 LIMIT 1`;
    return row === undefined ? undefined : yield* find(row.path, reader);
  });

  const remember = Effect.fn("NotesService.remember")(function* (
    input: NoteRememberInput,
    reader: NoteReader,
  ) {
    const existing = input.url === undefined ? undefined : yield* sameUrl(input.url, reader);
    if (existing !== undefined) return { note: withoutId(existing), created: false };
    const image = input.url === undefined ? null : yield* preview.image(input.url);
    const path = yield* freePath(`Inbox/${safeFileName(input.title)}`);
    const access = defaultAccess(reader);
    yield* insert({ path, body: memoryBody(input, image), author: authorOf(reader), ...access });
    // A Papero's own memory stays out of the shared daily page, or its title would reach others.
    if (access.visibility === "all") yield* linkInDaily(noteTitleFromPath(path));
    yield* notify;
    return { note: withoutId(yield* found(path, USER)), created: true };
  }, Effect.mapError(storageError));

  const list = selectSummaries(sql, USER).pipe(
    Effect.map((notes) => ({ notes })),
    Effect.mapError(storageError),
  );
  const live = <A>(read: Effect.Effect<A, QuackError>) => liveRead(changes, read);

  return NotesService.of({
    // ponytail: every write re-sends the whole list; send changed rows only if vaults grow large.
    subscribe: live(list),
    subscribeNote: (path) => live(Effect.map(get(path, USER), (note) => ({ note: note ?? null }))),
    get,
    create,
    update,
    write,
    remove,
    move,
    search,
    backlinks,
    remember,
  });
});

export const layer = Layer.effect(NotesService, make).pipe(Layer.provide(QuackChangesLayer));
