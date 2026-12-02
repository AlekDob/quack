import {
  Note,
  NoteSearchHit,
  NoteSummary,
  noteLinks,
  noteTags,
  noteTitleFromPath,
  type PaperoId,
} from "@t3tools/contracts";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import type * as SqlClient from "effect/sql/SqlClient";

/** Who reads: the user sees everything, an outside agent all but "none", a Papero what it is given. */
export type NoteReader =
  | { readonly kind: "user" }
  | { readonly kind: "agent" }
  | { readonly kind: "papero"; readonly id: PaperoId };

type Params = ReadonlyArray<string | number>;

/** The SQL condition on `n` (quack_notes) for what `reader` may see. */
const visibleTo = (reader: NoteReader): { where: string; params: Params } => {
  switch (reader.kind) {
    case "user":
      return { where: "1 = 1", params: [] };
    case "agent":
      return { where: "n.visibility <> 'none'", params: [] };
    case "papero":
      return {
        where: `(n.visibility = 'all' OR (n.visibility = 'some' AND EXISTS (
          SELECT 1 FROM quack_note_agents a WHERE a.note_id = n.id AND a.papero_id = ?)))`,
        params: [reader.id],
      };
  }
};

// char(31) cannot appear in a tag or a Papero id, so it splits the grouped lists safely.
const SUMMARY_COLUMNS = `n.id, n.path, n.title, n.visibility, n.author,
  n.created_at AS "createdAt", n.updated_at AS "updatedAt",
  (SELECT group_concat(tag, char(31)) FROM quack_note_tags t WHERE t.note_id = n.id) AS tags,
  (SELECT group_concat(papero_id, char(31)) FROM quack_note_agents a WHERE a.note_id = n.id)
    AS "visibleTo"`;

const splitList = (value: unknown) =>
  typeof value === "string" && value !== "" ? value.split("\u001f") : [];
const withLists = (row: Record<string, unknown>) => ({
  ...row,
  tags: splitList(row.tags),
  visibleTo: splitList(row.visibleTo),
});

const decodeSummaries = Schema.decodeUnknownEffect(Schema.Array(NoteSummary));
const decodeNotes = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ ...Note.fields, id: Schema.String })),
);
const decodeHits = Schema.decodeUnknownEffect(Schema.Array(NoteSearchHit));

const rows = (sql: SqlClient.SqlClient, text: string, params: Params) =>
  sql
    .unsafe<Record<string, unknown>>(text, params)
    .pipe(Effect.map((found) => found.map(withLists)));

/** Every note `reader` may see, newest first, without bodies. */
export const selectSummaries = (sql: SqlClient.SqlClient, reader: NoteReader) => {
  const visible = visibleTo(reader);
  return rows(
    sql,
    `SELECT ${SUMMARY_COLUMNS} FROM quack_notes n WHERE ${visible.where}
      ORDER BY n.updated_at DESC, n.path`,
    visible.params,
  ).pipe(Effect.flatMap(decodeSummaries));
};

/** The note at `path` (any case) if `reader` may see it, with its row id. */
export const selectNote = (sql: SqlClient.SqlClient, reader: NoteReader, path: string) => {
  const visible = visibleTo(reader);
  return rows(
    sql,
    `SELECT ${SUMMARY_COLUMNS}, n.body FROM quack_notes n WHERE n.path = ? AND ${visible.where}`,
    [path, ...visible.params],
  ).pipe(
    Effect.flatMap(decodeNotes),
    Effect.map((found) => found[0]),
  );
};

/** Each word must start a word of the title or body; quotes keep FTS5 syntax out of user text. */
const ftsQuery = (query: string) =>
  query
    .split(/\s+/)
    .filter((word) => word !== "")
    .map((word) => `"${word.replaceAll('"', '""')}"*`)
    .join(" ");

interface SearchInput {
  readonly query: string;
  readonly tag: string | undefined;
  readonly limit: number;
}

/** Best matches first (title counts more), or newest first without a query. */
const searchSql = (reader: NoteReader, input: SearchInput) => {
  const visible = visibleTo(reader);
  const match = ftsQuery(input.query);
  const tag =
    input.tag === undefined
      ? ""
      : "AND EXISTS (SELECT 1 FROM quack_note_tags t2 WHERE t2.note_id = n.id AND t2.tag = ?)";
  const tagParams = input.tag === undefined ? [] : [input.tag.toLowerCase()];
  const filter = [...visible.params, ...tagParams, input.limit];
  if (match === "")
    return {
      text: `SELECT ${SUMMARY_COLUMNS}, substr(n.body, 1, 160) AS snippet FROM quack_notes n
        WHERE ${visible.where} ${tag} ORDER BY n.updated_at DESC LIMIT ?`,
      params: filter,
    };
  return {
    text: `SELECT ${SUMMARY_COLUMNS}, snippet(quack_notes_fts, 2, '[', ']', '…', 16) AS snippet
      FROM quack_notes_fts f JOIN quack_notes n ON n.id = f.note_id
      WHERE quack_notes_fts MATCH ? AND ${visible.where} ${tag}
      ORDER BY bm25(quack_notes_fts, 0, 5, 1), n.updated_at DESC LIMIT ?`,
    params: [match, ...filter],
  };
};

export const searchNotes = Effect.fn("NotesIndex.search")(function* (
  sql: SqlClient.SqlClient,
  reader: NoteReader,
  input: SearchInput,
) {
  const { text, params } = searchSql(reader, input);
  return yield* decodeHits(yield* rows(sql, text, params));
});

/** Notes `reader` may see that link `title`, with their bodies. */
export const selectLinking = (sql: SqlClient.SqlClient, reader: NoteReader, title: string) => {
  const visible = visibleTo(reader);
  return rows(
    sql,
    `SELECT ${SUMMARY_COLUMNS}, n.body FROM quack_notes n
      JOIN quack_note_links l ON l.note_id = n.id
      WHERE l.target = ? AND ${visible.where} ORDER BY n.updated_at DESC`,
    [title.toLowerCase(), ...visible.params],
  ).pipe(Effect.flatMap(decodeNotes));
};

/** Rebuilds the links, tags and search row of one note from its body. */
export const indexNote = Effect.fn("NotesIndex.write")(function* (
  sql: SqlClient.SqlClient,
  note: { readonly id: string; readonly path: string; readonly body: string },
) {
  yield* unindexNote(sql, note.id);
  for (const target of noteLinks(note.body))
    yield* sql`INSERT INTO quack_note_links (note_id, target) VALUES (${note.id}, ${target})`;
  for (const tag of noteTags(note.body))
    yield* sql`INSERT INTO quack_note_tags (note_id, tag) VALUES (${note.id}, ${tag})`;
  yield* sql`INSERT INTO quack_notes_fts (note_id, title, body)
    VALUES (${note.id}, ${noteTitleFromPath(note.path)}, ${note.body})`;
});

export const unindexNote = Effect.fn("NotesIndex.remove")(function* (
  sql: SqlClient.SqlClient,
  id: string,
) {
  yield* sql`DELETE FROM quack_note_links WHERE note_id = ${id}`;
  yield* sql`DELETE FROM quack_note_tags WHERE note_id = ${id}`;
  yield* sql`DELETE FROM quack_notes_fts WHERE note_id = ${id}`;
});

/** Replaces which Paperi may read a note; only "some" keeps a list. */
export const setNoteAgents = Effect.fn("NotesIndex.agents")(function* (
  sql: SqlClient.SqlClient,
  id: string,
  paperi: ReadonlyArray<PaperoId>,
) {
  yield* sql`DELETE FROM quack_note_agents WHERE note_id = ${id}`;
  for (const paperoId of new Set(paperi))
    yield* sql`INSERT INTO quack_note_agents (note_id, papero_id) VALUES (${id}, ${paperoId})`;
});
