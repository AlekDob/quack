import { noteTitleFromPath } from "@t3tools/contracts/quack/notes";
import { PaperoId } from "@t3tools/contracts/quack/paperi";
import { randomUuidV4 } from "@t3tools/provider-core/server/randomUuid";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as SqlClient from "effect/sql/SqlClient";

import { indexNote, setNoteAgents, unindexNote } from "./notesQueries.ts";

interface LegacyNote {
  readonly path: string;
  readonly body: string;
  readonly updated_at: number;
}

// Older builds kept who may read a note in its front matter: `agenti: [id, id]`.
const AGENTS_RE = /^---\n[\s\S]*?^agenti:\s*\[([^\]]*)\][\s\S]*?^---$/mu;

export const legacyNoteAgents = (body: string): PaperoId[] =>
  (AGENTS_RE.exec(body)?.[1] ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter((id) => id.length > 0)
    .map((id) => PaperoId.make(id));

/** A note with nothing typed yet: only its heading and empty bullets. */
export const isBlankNote = (body: string) =>
  body.split("\n").every((line) => /^(#.*|\s*-?\s*)$/u.test(line));

const tableExists = (sql: SqlClient.SqlClient, name: string) =>
  sql<{ readonly name: string }>`SELECT name FROM sqlite_master
    WHERE type = 'table' AND name = ${name}`.pipe(Effect.map((rows) => rows.length > 0));

const importOne = Effect.fn("QuackNotes.importLegacyNote")(function* (
  sql: SqlClient.SqlClient,
  legacy: LegacyNote,
) {
  const existing = yield* sql<{ readonly id: string; readonly body: string }>`SELECT id, body
    FROM quack_notes WHERE path = ${legacy.path}`;
  // Opening Brain creates today's empty daily note, which must not hide the real one.
  if (existing[0] && !isBlankNote(existing[0].body)) return;
  if (existing[0]) {
    yield* sql`DELETE FROM quack_notes WHERE id = ${existing[0].id}`;
    yield* unindexNote(sql, existing[0].id);
  }
  const id = yield* randomUuidV4;
  const at = DateTime.formatIso(DateTime.makeUnsafe(legacy.updated_at));
  const agents = legacyNoteAgents(legacy.body);
  yield* sql`INSERT INTO quack_notes (id, path, title, body, visibility, author, created_at,
      updated_at)
    VALUES (${id}, ${legacy.path}, ${noteTitleFromPath(legacy.path)}, ${legacy.body},
      ${agents.length > 0 ? "some" : "all"}, 'user', ${at}, ${at})`;
  yield* setNoteAgents(sql, id, agents);
  yield* indexNote(sql, { id, path: legacy.path, body: legacy.body });
});

/**
 * Moves the notes of the older path/body table (set aside by QuackTables) into Brain once, then
 * renames that table so a note deleted later does not come back on the next start.
 */
export const importLegacyNotes = Effect.fn("QuackNotes.importLegacy")(function* (
  sql: SqlClient.SqlClient,
) {
  if (!(yield* tableExists(sql, "quack_notes_legacy"))) return;
  const rows = yield* sql<LegacyNote>`SELECT path, body, updated_at FROM quack_notes_legacy`;
  yield* sql.withTransaction(
    Effect.gen(function* () {
      for (const row of rows) yield* importOne(sql, row);
      yield* sql`ALTER TABLE quack_notes_legacy RENAME TO quack_notes_legacy_imported`;
    }),
  );
});
