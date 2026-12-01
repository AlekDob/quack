// Quack: Notes, the person's markdown vault (ported from Alek Notes). A note is a path, a markdown
// body with YAML frontmatter and Logseq-style "- " blocks, and the time of its last edit.
import * as Schema from "effect/Schema";

import { TrimmedNonEmptyString } from "../baseSchemas.ts";

/** A vault path: relative, ends in .md, no "..", no control characters (Alek Notes' isValidPath). */
const isValidNotePath = (path: string): boolean =>
  path.length <= 300 &&
  /\.md$/i.test(path) &&
  !path.startsWith("/") &&
  !path.includes("\\") &&
  ![...path].some((char) => char.charCodeAt(0) < 32) &&
  path.split("/").every((part) => part.trim() !== "" && part !== ".." && part !== ".");

export const QuackNotePath = Schema.String.check(
  Schema.makeFilter(
    (path: string) => isValidNotePath(path) || 'Expected a relative path ending in .md, no ".."',
  ),
);
const QUACK_NOTE_MAX_BYTES = 1_000_000;
export const QuackNoteBody = Schema.String.check(Schema.isMaxLength(QUACK_NOTE_MAX_BYTES));
/** Milliseconds since the epoch, as Alek Notes stores it. */
const EditTime = Schema.Number;

export const QuackNote = Schema.Struct({
  path: QuackNotePath,
  body: QuackNoteBody,
  updatedAt: EditTime,
});
export type QuackNote = typeof QuackNote.Type;

/** Who may read a note (frontmatter `agenti`): every agent, none, or these Papero ids. */
export const QuackNoteAgents = Schema.Union([
  Schema.Literals(["tutti", "nessuno"]),
  Schema.Array(Schema.String),
]);
export type QuackNoteAgents = typeof QuackNoteAgents.Type;

/** A note without its body, for the vault index. */
export const QuackNoteMeta = Schema.Struct({
  path: QuackNotePath,
  updatedAt: EditTime,
  /** The supertag (`tipo`): Project, Human, Info, Tool or Bookmark. */
  type: Schema.NullOr(Schema.String),
  topics: Schema.Array(Schema.String),
  agents: QuackNoteAgents,
  /** Titles of the notes it [[links]] to: backlinks and the graph come from the index alone. */
  links: Schema.optional(Schema.Array(Schema.String)),
});
export type QuackNoteMeta = typeof QuackNoteMeta.Type;

/**
 * The vault index stream: the first event (`reset`) holds every note, the next ones only what
 * changed, so a save does not resend the whole vault.
 */
export const QuackNotesIndexEvent = Schema.Struct({
  reset: Schema.Boolean,
  notes: Schema.Array(QuackNoteMeta),
  removed: Schema.Array(QuackNotePath),
});
export type QuackNotesIndexEvent = typeof QuackNotesIndexEvent.Type;

export const QuackNoteRef = Schema.Struct({ path: QuackNotePath });
export const QuackNoteResult = Schema.Struct({ note: Schema.NullOr(QuackNote) });
export type QuackNoteResult = typeof QuackNoteResult.Type;

export const QuackNoteWriteInput = Schema.Struct({ path: QuackNotePath, body: QuackNoteBody });
export type QuackNoteWriteInput = typeof QuackNoteWriteInput.Type;

/** One batch in one transaction, last write wins (Alek Notes' POST /api/notes). */
export const QuackNotesApplyInput = Schema.Struct({
  put: Schema.Array(
    Schema.Struct({
      path: QuackNotePath,
      body: QuackNoteBody,
      updatedAt: Schema.optional(EditTime),
    }),
  ),
  remove: Schema.Array(QuackNotePath),
});
export type QuackNotesApplyInput = typeof QuackNotesApplyInput.Type;

export const QuackNoteMoveInput = Schema.Struct({ from: QuackNotePath, to: QuackNotePath });
export type QuackNoteMoveInput = typeof QuackNoteMoveInput.Type;

const QUACK_NOTE_SEARCH_LIMIT = 100;
export const QuackNoteSearchInput = Schema.Struct({
  query: Schema.optional(Schema.String.check(Schema.isMaxLength(500))),
  type: Schema.optional(TrimmedNonEmptyString),
  topic: Schema.optional(TrimmedNonEmptyString),
  limit: Schema.optional(
    Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: QUACK_NOTE_SEARCH_LIMIT })),
  ),
});
export type QuackNoteSearchInput = typeof QuackNoteSearchInput.Type;

export const QuackNoteSearchResult = Schema.Struct({
  notes: Schema.Array(Schema.Struct({ ...QuackNoteMeta.fields, excerpt: Schema.String })),
});
export type QuackNoteSearchResult = typeof QuackNoteSearchResult.Type;
