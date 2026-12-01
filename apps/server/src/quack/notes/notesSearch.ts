import * as Effect from "effect/Effect";
import type * as SqlClient from "effect/sql/SqlClient";

import { canRead, type NoteReader } from "./noteAccess.ts";
import {
  asSupertag,
  cleanTopic,
  type Frontmatter,
  fold,
  noteTopics,
  parseFrontmatter,
  titleFromPath,
} from "./noteText.ts";
import { selectNotes, type StoredNote } from "./paperoNotes.ts";

export interface NoteFilter {
  readonly type?: string | undefined;
  readonly topic?: string | undefined;
}

const queryWords = (query: string) => fold(query).split(/\s+/).filter(Boolean);

/**
 * Notes that may hold every word of the query. Words of 3+ characters go to the trigram index;
 * without it, or with only shorter words, every note is a candidate.
 */
// ponytail: the fallback reads the whole vault; fine for a personal vault of a few thousand notes.
export const searchCandidates = Effect.fn("NotesSearch.candidates")(function* (
  sql: SqlClient.SqlClient,
  hasIndex: boolean,
  query: string,
) {
  const long = queryWords(query).filter((word) => Array.from(word).length >= 3);
  if (!hasIndex || long.length === 0) return yield* selectNotes(sql, "1 = 1", []);
  const match = long.map((word) => `"${word.replaceAll('"', '""')}"`).join(" ");
  return yield* sql.unsafe<StoredNote>(
    `SELECT notes.path, notes.body, notes.updated_at AS "updatedAt"
      FROM quack_notes_search AS search
      INNER JOIN quack_notes AS notes ON notes.path = search.path
      WHERE quack_notes_search MATCH ?`,
    [match],
  );
});

function matchesFilter(note: StoredNote, { type, topic }: NoteFilter) {
  if (type === undefined && topic === undefined) return true;
  const frontmatter = parseFrontmatter(note.body);
  if (type !== undefined && asSupertag(frontmatter.props.tipo) !== asSupertag(type)) return false;
  return topic === undefined || hasTopic(frontmatter, note.body, cleanTopic(topic));
}

/** Alek Notes' hasTopic: in the frontmatter, or written as an inline #tag in a block. */
function hasTopic(frontmatter: Frontmatter, body: string, topic: string) {
  if (noteTopics(frontmatter).includes(topic)) return true;
  const escaped = topic.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|\\s)#${escaped}(?![\\w-])`, "i").test(body);
}

/**
 * Alek Notes' findNotes: every word in the path or body (case and accents ignored), the type and
 * topic filters, then notes titled like the query first, then newest.
 */
export function rankNotes(
  candidates: ReadonlyArray<StoredNote>,
  query: string,
  filter: NoteFilter,
  reader: NoteReader,
  limit: number,
): Array<StoredNote> {
  const words = queryWords(query);
  const hasAll = (text: string) => {
    const folded = fold(text);
    return words.every((word) => folded.includes(word));
  };
  const titled = (note: StoredNote) =>
    words.length > 0 && hasAll(titleFromPath(note.path)) ? 1 : 0;
  return candidates
    .filter(
      (note) =>
        hasAll(`${note.path} ${note.body}`) && matchesFilter(note, filter) && canRead(note, reader),
    )
    .toSorted((a, b) => titled(b) - titled(a) || b.updatedAt - a.updatedAt)
    .slice(0, limit);
}
