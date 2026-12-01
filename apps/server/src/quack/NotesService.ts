// @effect-diagnostics-next-line nodeBuiltinImport:off -- Effect's Digest is effectful; a dedupe key stays a plain function.
import * as NodeCrypto from "node:crypto";

import {
  QuackError,
  type QuackNoteMeta,
  type QuackNoteResult,
  type QuackNotesApplyInput,
  type QuackNoteSearchInput,
  type QuackNotesIndexEvent,
} from "@t3tools/contracts";
import { randomUuidV4 } from "@t3tools/provider-core/server/randomUuid";
import * as Clock from "effect/Clock";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as PubSub from "effect/PubSub";
import * as Schema from "effect/Schema";
import * as SqlClient from "effect/sql/SqlClient";
import * as Stream from "effect/Stream";

import { canEdit, canRead, noteAgents, paperoFolder, type NoteReader } from "./notes/noteAccess.ts";
import { NOTES_SEARCH_TABLE } from "./notes/notesTables.ts";
import { rankNotes, searchCandidates } from "./notes/notesSearch.ts";
import {
  asSupertag,
  buildFrontmatter,
  dailyPath,
  extractWikiLinks,
  freePath,
  joinFrontmatter,
  linkInDaily,
  linksTo,
  normalizeUrl,
  noteTopics,
  parseFrontmatter,
  renameWikiLinks,
  romeDayId,
  safeFileName,
  supertagFolder,
  SUPERTAGS,
  titleFromPath,
} from "./notes/noteText.ts";
import { linkTaskBlocks } from "./notes/blockTasks.ts";
import { selectNotes, type StoredNote } from "./notes/paperoNotes.ts";
import { syncTaskIndex, withTaskIds } from "./notes/taskIndex.ts";
import { ensureQuackTables } from "./QuackTables.ts";

export type { NoteReader } from "./notes/noteAccess.ts";
export type { StoredNote } from "./notes/paperoNotes.ts";

/** What one committed batch changed, for live readers. */
export interface NotesChange {
  readonly put: ReadonlyArray<StoredNote>;
  readonly removed: ReadonlyArray<string>;
  /** A task note changed, so the planner's lists are stale. */
  readonly tasksChanged: boolean;
}

/** Alek Notes' `remember` input, already checked by the tool's schema. */
export interface RememberInput {
  readonly title: string;
  readonly body?: string | undefined;
  readonly tags?: ReadonlyArray<string> | undefined;
  readonly supertag?: string | undefined;
  readonly url?: string | undefined;
}

export class NotesService extends Context.Service<
  NotesService,
  {
    /** Every batch the vault commits, in order. */
    readonly changes: PubSub.PubSub<NotesChange>;
    readonly index: (reader: NoteReader) => Effect.Effect<Array<QuackNoteMeta>, QuackError>;
    /** Alek's index: every note first, then only what changed. */
    readonly subscribeIndex: Stream.Stream<QuackNotesIndexEvent, QuackError>;
    readonly read: (
      path: string,
      reader: NoteReader,
    ) => Effect.Effect<StoredNote | undefined, QuackError>;
    readonly subscribeNote: (path: string) => Stream.Stream<QuackNoteResult, QuackError>;
    readonly write: (
      path: string,
      body: string,
      reader: NoteReader,
    ) => Effect.Effect<StoredNote, QuackError>;
    /** Alek's batch: puts and removes in one transaction, last write wins. */
    readonly apply: (input: QuackNotesApplyInput) => Effect.Effect<void, QuackError>;
    readonly remove: (path: string, reader: NoteReader) => Effect.Effect<void, QuackError>;
    /** Moves or renames a note; [[links]] to its old title follow, in one transaction. */
    readonly move: (
      from: string,
      to: string,
      reader: NoteReader,
    ) => Effect.Effect<StoredNote, QuackError>;
    readonly search: (
      input: QuackNoteSearchInput,
      reader: NoteReader,
    ) => Effect.Effect<Array<StoredNote>, QuackError>;
    readonly backlinks: (
      path: string,
      reader: NoteReader,
    ) => Effect.Effect<Array<StoredNote>, QuackError>;
    /** A memory becomes a note linked from today's Daily note; the same URL is saved once. */
    readonly remember: (
      input: RememberInput,
      reader: NoteReader,
    ) => Effect.Effect<{ readonly note: StoredNote; readonly created: boolean }, QuackError>;
  }
>()("t3/quack/NotesService") {}

const fail = (message: string) => new QuackError({ message });
const isQuackError = Schema.is(QuackError);
const storageError = (cause: unknown) =>
  isQuackError(cause)
    ? cause
    : new QuackError({ message: "Quack could not read or save the note. Try again.", cause });

function toMeta(note: StoredNote): QuackNoteMeta {
  const frontmatter = parseFrontmatter(note.body);
  return {
    path: note.path,
    updatedAt: note.updatedAt,
    type: asSupertag(frontmatter.props.tipo),
    topics: noteTopics(frontmatter),
    agents: noteAgents(frontmatter),
    links: extractWikiLinks(note.body),
  };
}

/** A search result for the UI: the note's metadata and the start of its text, not the body. */
export const toSearchHit = (note: StoredNote) => ({
  ...toMeta(note),
  excerpt: parseFrontmatter(note.body).content.trim().slice(0, 300),
});

const sha = (text: string) =>
  NodeCrypto.createHash("sha256").update(text).digest("hex").slice(0, 32);

/** The markdown of a remembered note: frontmatter, tags, then the body as "- " blocks. */
function rememberedBody(
  input: RememberInput,
  id: string,
  url: string | undefined,
  reader: NoteReader,
) {
  const blocks = (input.body ?? url ?? "")
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => (/^\s*([-*+]|#)/.test(line) ? line : `- ${line}`));
  const tipo = input.supertag === undefined ? "" : (asSupertag(input.supertag) ?? "");
  const built = parseFrontmatter(
    buildFrontmatter(
      { tipo, url: url ?? "", fonte: "agente", "brain-id": id },
      `${blocks.join("\n") || "- "}\n`,
    ),
  );
  const tags = [...new Set((input.tags ?? []).map((tag) => tag.replace(/^#/, "").toLowerCase()))];
  return joinFrontmatter(
    [
      ...built.lines,
      ...(typeof reader === "object" ? [`agenti: [${reader.id}]`] : []),
      ...(tags.length > 0 ? ["tags:", ...tags.map((tag) => `  - ${tag}`)] : []),
    ],
    built.content,
  );
}

function rememberedBase(input: RememberInput, reader: NoteReader) {
  const name = safeFileName(input.title);
  if (typeof reader === "object") return `${paperoFolder(reader.name)}${name}`;
  const tag = asSupertag(input.supertag);
  return tag === null ? `Inbox/${name}` : `${supertagFolder(tag)}/${name}`;
}

const make = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* ensureQuackTables();
  const hasIndex =
    (yield* sql`SELECT 1 FROM sqlite_master WHERE name = ${NOTES_SEARCH_TABLE}`).length > 0;
  const changes = yield* PubSub.unbounded<NotesChange>();

  const get = (path: string) =>
    selectNotes(sql, "path = ?", [path]).pipe(Effect.map((rows) => rows[0]));
  const allPaths = sql<{ readonly path: string }>`SELECT path FROM quack_notes`.pipe(
    Effect.map((rows) => rows.map((row) => row.path)),
  );
  const withLinks = selectNotes(sql, "instr(body, '[[') > 0", []);

  const commit = Effect.fn("NotesService.commit")(function* (
    puts: ReadonlyArray<StoredNote>,
    remove: ReadonlyArray<string>,
  ) {
    const withIds = yield* withTaskIds(sql, puts);
    const now = yield* Clock.currentTimeMillis;
    const { put, removed, tasksChanged } = yield* sql.withTransaction(
      Effect.gen(function* () {
        const linked = yield* linkTaskBlocks(sql, withIds, remove, now);
        for (const note of linked.put)
          yield* sql`INSERT INTO quack_notes (path, body, updated_at)
            VALUES (${note.path}, ${note.body}, ${note.updatedAt})
            ON CONFLICT (path) DO UPDATE SET body = excluded.body, updated_at = excluded.updated_at`;
        for (const path of linked.remove) yield* sql`DELETE FROM quack_notes WHERE path = ${path}`;
        const changed = yield* syncTaskIndex(sql, linked.put, linked.remove);
        return { put: linked.put, removed: linked.remove, tasksChanged: changed };
      }),
    );
    yield* PubSub.publish(changes, { put, removed, tasksChanged });
    return put;
  });

  /** The note a reader may change, or the reason it may not. */
  const editable = Effect.fn("NotesService.editable")(function* (path: string, reader: NoteReader) {
    const note = yield* get(path);
    if (note === undefined || !canRead(note, reader)) return yield* fail(`Note not found: ${path}`);
    if (!canEdit(note, reader))
      return yield* fail(`${path} was locked by the user: ask the user to change it.`);
    return note;
  });

  const index = Effect.fn("NotesService.index")(function* (reader: NoteReader) {
    const notes = yield* selectNotes(sql, "1 = 1 ORDER BY path", []);
    return notes.filter((note) => canRead(note, reader)).map(toMeta);
  }, Effect.mapError(storageError));

  const read = Effect.fn("NotesService.read")(function* (path: string, reader: NoteReader) {
    const note = yield* get(path);
    return note !== undefined && canRead(note, reader) ? note : undefined;
  }, Effect.mapError(storageError));

  const write = Effect.fn("NotesService.write")(function* (
    path: string,
    body: string,
    reader: NoteReader,
  ) {
    const before = yield* get(path);
    if (before !== undefined) yield* editable(path, reader);
    const [note] = yield* commit([{ path, body, updatedAt: yield* Clock.currentTimeMillis }], []);
    return note!;
  }, Effect.mapError(storageError));

  const apply = Effect.fn("NotesService.apply")(function* (input: QuackNotesApplyInput) {
    const now = yield* Clock.currentTimeMillis;
    yield* commit(
      input.put.map((note) => ({ ...note, updatedAt: note.updatedAt ?? now })),
      input.remove,
    );
  }, Effect.mapError(storageError));

  const remove = Effect.fn("NotesService.remove")(function* (path: string, reader: NoteReader) {
    yield* editable(path, reader);
    yield* commit([], [path]);
  }, Effect.mapError(storageError));

  const move = Effect.fn("NotesService.move")(function* (
    from: string,
    to: string,
    reader: NoteReader,
  ) {
    const old = yield* editable(from, reader);
    const clash = (yield* allPaths).some(
      (path) => path !== from && path.toLowerCase() === to.toLowerCase(),
    );
    if (clash) return yield* fail(`A note already exists at ${to}`);
    const [a, b] = [titleFromPath(from), titleFromPath(to)];
    const now = yield* Clock.currentTimeMillis;
    const relinked = (yield* withLinks)
      .filter((note) => note.path !== from && renameWikiLinks(note.body, a, b) !== note.body)
      .map((note) => ({ path: note.path, body: renameWikiLinks(note.body, a, b), updatedAt: now }));
    const moved = { path: to, body: renameWikiLinks(old.body, a, b), updatedAt: now };
    yield* commit([moved, ...relinked], to === from ? [] : [from]);
    return moved;
  }, Effect.mapError(storageError));

  const search = Effect.fn("NotesService.search")(function* (
    input: QuackNoteSearchInput,
    reader: NoteReader,
  ) {
    const query = input.query ?? "";
    const candidates = yield* searchCandidates(sql, hasIndex, query);
    return rankNotes(candidates, query, input, reader, input.limit ?? 20);
  }, Effect.mapError(storageError));

  const backlinks = Effect.fn("NotesService.backlinks")(function* (
    path: string,
    reader: NoteReader,
  ) {
    const title = titleFromPath(path);
    return (yield* withLinks)
      .filter((note) => note.path !== path && linksTo(note.body, title) && canRead(note, reader))
      .toSorted((a, b) => b.updatedAt - a.updatedAt);
  }, Effect.mapError(storageError));

  /** The note a memory already lives in: same brain-id, or same URL. */
  const findMemory = Effect.fn("NotesService.findMemory")(function* (id: string, url: string) {
    const candidates = yield* selectNotes(sql, "instr(body, 'url:') > 0 OR instr(body, ?) > 0", [
      id,
    ]);
    return candidates.find((note) => {
      const { props } = parseFrontmatter(note.body);
      return props["brain-id"] === id || normalizeUrl(props.url ?? "") === url;
    });
  });

  const remember = Effect.fn("NotesService.remember")(function* (
    input: RememberInput,
    reader: NoteReader,
  ) {
    const url = input.url === undefined ? undefined : normalizeUrl(input.url);
    if (url === null) return yield* fail("url must be a valid http(s) link.");
    if (input.supertag !== undefined && asSupertag(input.supertag) === null)
      return yield* fail(`supertag must be one of: ${SUPERTAGS.join(", ")}.`);
    const id = url === undefined ? `r-${yield* randomUuidV4}` : `u-${sha(url)}`;
    const existing = url === undefined ? undefined : yield* findMemory(id, url);
    if (existing !== undefined && canRead(existing, reader))
      return { note: existing, created: false };
    const now = yield* Clock.currentTimeMillis;
    const taken = new Set((yield* allPaths).map((path) => path.toLowerCase()));
    const path = freePath(rememberedBase(input, reader), taken);
    const note = { path, body: rememberedBody(input, id, url, reader), updatedAt: now };
    // ponytail: Alek Notes also stores a link's preview image (`image:`); add it with a fetcher.
    const day = romeDayId(now);
    const daily = yield* get(dailyPath(day));
    const linked = linkInDaily(daily?.body, day, titleFromPath(path));
    const [saved] = yield* commit(
      [note, { path: dailyPath(day), body: linked, updatedAt: now }],
      [],
    );
    return { note: saved!, created: true };
  }, Effect.mapError(storageError));

  const subscribeIndex: Stream.Stream<QuackNotesIndexEvent, QuackError> = Stream.unwrap(
    Effect.map(PubSub.subscribe(changes), (subscription) =>
      Stream.concat(
        Stream.fromEffect(
          Effect.map(index("alek"), (notes) => ({ reset: true, notes, removed: [] })),
        ),
        Stream.fromSubscription(subscription).pipe(
          Stream.map((change) => ({
            reset: false,
            notes: change.put.map(toMeta),
            removed: [...change.removed],
          })),
        ),
      ),
    ),
  );

  const subscribeNote = (path: string): Stream.Stream<QuackNoteResult, QuackError> => {
    const current = Effect.map(read(path, "alek"), (note) => ({ note: note ?? null }));
    const touches = (change: NotesChange) =>
      change.removed.includes(path) || change.put.some((note) => note.path === path);
    return Stream.unwrap(
      Effect.map(PubSub.subscribe(changes), (subscription) =>
        Stream.concat(
          Stream.fromEffect(current),
          Stream.fromSubscription(subscription).pipe(
            Stream.filter(touches),
            Stream.mapEffect(() => current),
          ),
        ),
      ),
    );
  };

  return NotesService.of({
    changes,
    index,
    subscribeIndex,
    read,
    subscribeNote,
    write,
    apply,
    remove,
    move,
    search,
    backlinks,
    remember,
  });
});

export const layer = Layer.effect(NotesService, make);
