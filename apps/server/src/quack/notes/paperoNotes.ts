// A Papero's memory lives in the vault: one note per entry under `Paperi/<Name>/`, readable by
// that Papero only. Entries Alek wrote carry `bloccata: true`, so the Papero cannot change them.
import type { Papero, PaperoMemory, PaperoMemoryOwner } from "@t3tools/contracts";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import type * as SqlClient from "effect/sql/SqlClient";

import { canRead, isLocked, noteAgents, paperoFolder } from "./noteAccess.ts";
import { joinFrontmatter, parseFrontmatter, safeFileName, titleFromPath } from "./noteText.ts";
import { taskFromNote } from "./taskNotes.ts";

export interface StoredNote {
  readonly path: string;
  readonly body: string;
  readonly updatedAt: number;
}

export const memoryPath = (paperoName: string, id: string) =>
  `${paperoFolder(paperoName)}${safeFileName(id)}.md`;

export const memoryNoteBody = (paperoId: string, text: string, owner: PaperoMemoryOwner) =>
  joinFrontmatter(
    [`agenti: [${paperoId}]`, owner === "user" ? "bloccata: true" : "fonte: agente"],
    `${text.trim()}\n`,
  );

/** A note as a memory entry; `id` is its title (or its path when shared from elsewhere). */
export function noteToMemory(note: StoredNote, id = titleFromPath(note.path)): PaperoMemory {
  const frontmatter = parseFrontmatter(note.body);
  const text = frontmatter.content.trim();
  return {
    id: id.slice(0, 200),
    text: text === "" ? "(empty)" : text.length > 2000 ? `${text.slice(0, 1999)}…` : text,
    owner: isLocked(frontmatter) ? "user" : "bot",
    updatedAt: DateTime.formatIso(DateTime.makeUnsafe(note.updatedAt)),
  };
}

export const selectNotes = (
  sql: SqlClient.SqlClient,
  where: string,
  params: ReadonlyArray<string | number>,
) =>
  sql.unsafe<StoredNote>(
    `SELECT path, body, updated_at AS "updatedAt" FROM quack_notes WHERE ${where}`,
    params,
  );

/** Notes in a folder (a prefix ending in "/"), newest first. */
export const selectFolder = (sql: SqlClient.SqlClient, folder: string) =>
  selectNotes(sql, "substr(path, 1, ?) = ? ORDER BY updated_at DESC, path", [
    folder.length,
    folder,
  ]);

/**
 * What a Papero's turn shows: its own notes, then notes elsewhere whose `agenti` names it. Notes
 * open to every agent stay out: with `tutti` the default, that would be the whole vault.
 */
export const readPaperoMemory = Effect.fn("PaperoNotes.read")(function* (
  sql: SqlClient.SqlClient,
  papero: Pick<Papero, "id" | "name">,
) {
  const folder = paperoFolder(papero.name);
  const reader = { id: papero.id, name: papero.name };
  const own = (yield* selectFolder(sql, folder)).filter((note) => canRead(note, reader));
  const named = yield* selectNotes(
    sql,
    "instr(body, ?) > 0 AND substr(path, 1, ?) <> ? ORDER BY updated_at DESC, path",
    [papero.id, folder.length, folder],
  );
  // Tasks have their own tools: in every turn's memory they would only cost tokens.
  const shared = named.filter((note) => {
    const agents = noteAgents(parseFrontmatter(note.body));
    return Array.isArray(agents) && agents.includes(papero.id) && !taskFromNote(note);
  });
  return {
    own: own.map((note) => noteToMemory(note)),
    shared: shared.map((note) => noteToMemory(note, note.path)),
  };
});

/**
 * Copies the memory Paperi kept in `quack_papero_memories` into notes, once: the rows are deleted
 * in the same transaction. Two ids that make the same file name keep the newer entry.
 */
export const migratePaperoMemories = Effect.fn("PaperoNotes.migrate")(function* (
  sql: SqlClient.SqlClient,
) {
  const rows = yield* sql<{
    readonly paperoId: string;
    readonly name: string;
    readonly id: string;
    readonly text: string;
    readonly owner: PaperoMemoryOwner;
    readonly updatedAt: string;
  }>`SELECT memories.papero_id AS "paperoId", paperi.name, memories.id, memories.text,
      memories.owner, memories.updated_at AS "updatedAt"
    FROM quack_papero_memories AS memories
    INNER JOIN quack_paperi AS paperi ON paperi.id = memories.papero_id
    ORDER BY memories.updated_at DESC`;
  if (rows.length === 0) return;
  yield* sql.withTransaction(
    Effect.gen(function* () {
      for (const row of rows) {
        yield* sql`INSERT INTO quack_notes (path, body, updated_at)
          VALUES (${memoryPath(row.name, row.id)}, ${memoryNoteBody(row.paperoId, row.text, row.owner)},
            ${Date.parse(row.updatedAt) || 0})
          ON CONFLICT (path) DO NOTHING`;
      }
      yield* sql`DELETE FROM quack_papero_memories`;
    }),
  );
});
