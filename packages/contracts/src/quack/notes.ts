// Quack: Notes, a Logseq-style vault like Alek Notes. A note is a markdown file at a path; its
// blocks are "- " lines, [[Title]] links another note, #tag and a frontmatter `tags:` list tag it.
// Daily pages live at `Daily/YYYY-MM-DD.md`.
import * as Schema from "effect/Schema";

import { IsoDateTime, TrimmedNonEmptyString } from "../baseSchemas.ts";
import { PaperoId } from "./paperi.ts";

export const NOTE_BODY_MAX = 1_000_000;

/** Relative, ends in .md, no "." or ".." parts, no control characters. */
export const isValidNotePath = (path: string): boolean =>
  path.length <= 300 &&
  /\.md$/i.test(path) &&
  !path.startsWith("/") &&
  !path.includes("\\") &&
  ![...path].some((char) => char.charCodeAt(0) < 32) &&
  path.split("/").every((part) => part.trim() !== "" && part !== ".." && part !== ".");

export const NotePath = Schema.String.check(
  Schema.makeFilter(
    (path: string) => isValidNotePath(path) || 'Expected a relative path ending in .md, no ".."',
  ),
);
export type NotePath = typeof NotePath.Type;

/**
 * Which Paperi may read a note. "all": every Papero; "some": only `visibleTo`; "none": no agent.
 * Agents outside Quack (Claude Code, Coro over MCP) see every note except "none".
 */
export const NoteVisibility = Schema.Literals(["all", "some", "none"]);
export type NoteVisibility = typeof NoteVisibility.Type;

/** Who wrote a note first: the user, an outside agent, or a Papero (its id). */
export const NoteAuthor = TrimmedNonEmptyString;

export const NoteSummary = Schema.Struct({
  path: NotePath,
  title: Schema.String,
  tags: Schema.Array(Schema.String),
  visibility: NoteVisibility,
  visibleTo: Schema.Array(PaperoId),
  author: NoteAuthor,
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
  /** Frontmatter `tipo:` as Alek Notes writes it ("Tool", "Persona"): the note's supertag. */
  type: Schema.optional(Schema.String),
  /** Frontmatter `image:`: the http(s) preview of the note's `url:`, shown as its thumbnail. */
  image: Schema.optional(Schema.String),
  /** Frontmatter `progetto:`: the T3 project a task or project-status note belongs to. */
  project: Schema.optional(Schema.String),
});
export type NoteSummary = typeof NoteSummary.Type;

export const Note = Schema.Struct({ ...NoteSummary.fields, body: Schema.String });
export type Note = typeof Note.Type;

const body = Schema.String.check(Schema.isMaxLength(NOTE_BODY_MAX));

export const NoteCreateInput = Schema.Struct({
  path: NotePath,
  body: Schema.optional(body),
  /** Omitted: "all" for the user's notes. */
  visibility: Schema.optional(NoteVisibility),
  visibleTo: Schema.optional(Schema.Array(PaperoId)),
});
export type NoteCreateInput = typeof NoteCreateInput.Type;

export const NoteUpdateInput = Schema.Struct({
  path: NotePath,
  body: Schema.optional(body),
  visibility: Schema.optional(NoteVisibility),
  visibleTo: Schema.optional(Schema.Array(PaperoId)),
});
export type NoteUpdateInput = typeof NoteUpdateInput.Type;

export const NoteRef = Schema.Struct({ path: NotePath });
export type NoteRef = typeof NoteRef.Type;

export const NoteMoveInput = Schema.Struct({ from: NotePath, to: NotePath });
export type NoteMoveInput = typeof NoteMoveInput.Type;

export const NoteSearchInput = Schema.Struct({
  /** Every word must match a word start; accents ignored. Empty: newest first. */
  query: Schema.optional(Schema.String.check(Schema.isMaxLength(200))),
  /** Only notes with this tag. */
  tag: Schema.optional(TrimmedNonEmptyString),
  limit: Schema.optional(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 100 }))),
});
export type NoteSearchInput = typeof NoteSearchInput.Type;

/** An agent memory: a note in Inbox/ with url and tags in its frontmatter. Same url = same note. */
export const NoteRememberInput = Schema.Struct({
  title: TrimmedNonEmptyString.check(Schema.isMaxLength(200)),
  body: Schema.optional(Schema.String.check(Schema.isMaxLength(10_000))),
  tags: Schema.optional(
    Schema.Array(TrimmedNonEmptyString.check(Schema.isMaxLength(40))).check(Schema.isMaxLength(12)),
  ),
  url: Schema.optional(
    Schema.String.check(Schema.isMaxLength(2000), Schema.isPattern(/^https?:\/\/\S+$/i)),
  ),
});
export type NoteRememberInput = typeof NoteRememberInput.Type;

export const NoteSearchHit = Schema.Struct({
  ...NoteSummary.fields,
  /** The matching text with hits in [brackets]; the start of the note without a query. */
  snippet: Schema.String,
});
export type NoteSearchHit = typeof NoteSearchHit.Type;

export const NoteListResult = Schema.Struct({ notes: Schema.Array(NoteSummary) });
export type NoteListResult = typeof NoteListResult.Type;

export const NoteResult = Schema.Struct({ note: Schema.NullOr(Note) });
export type NoteResult = typeof NoteResult.Type;

export const NoteSearchResult = Schema.Struct({ hits: Schema.Array(NoteSearchHit) });
export type NoteSearchResult = typeof NoteSearchResult.Type;

export const NoteBacklink = Schema.Struct({
  path: NotePath,
  title: Schema.String,
  /** The lines that mention the note, without list markers, as Logseq shows them. */
  lines: Schema.Array(Schema.String),
});
export const NoteBacklinksResult = Schema.Struct({ backlinks: Schema.Array(NoteBacklink) });
export type NoteBacklinksResult = typeof NoteBacklinksResult.Type;

export const noteTitleFromPath = (path: string): string =>
  (path.split("/").pop() ?? path).replace(/\.md$/i, "");

const WIKI_LINK = /\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|[^\]]+)?\]\]/g;
// "#" at a line start or after a space, so URLs and "a#b" are not tags; "#a1a1aa" is a colour.
const INLINE_TAG = /(?:^|\s)#([\p{L}][\p{L}\d_-]*)/gu;
const HEX = /^(?=.*\d)[0-9a-f]{3,8}$/i;
const FRONTMATTER_TAG = /^\s+-\s+(.+)$/;

/** Titles a note links with [[Title]], [[Title|alias]] or [[Title#heading]], lowercase, once each. */
export const noteLinks = (body: string): ReadonlyArray<string> => [
  ...new Set([...body.matchAll(WIKI_LINK)].map((m) => m[1]!.trim().toLowerCase()).filter(Boolean)),
];

const FRONTMATTER_PROP = /^([A-Za-zÀ-ÿ0-9_-]+):\s?(.*)$/;

/** The frontmatter's `key: value` lines, keys in lower case, values unquoted. */
export const noteProps = (body: string): Readonly<Record<string, string>> => {
  const lines = body.split("\n");
  const end = lines[0]?.trim() === "---" ? lines.indexOf("---", 1) : -1;
  const props: Record<string, string> = {};
  for (const line of lines.slice(1, Math.max(end, 1))) {
    const match = FRONTMATTER_PROP.exec(line);
    if (match) props[match[1]!.toLowerCase()] = match[2]!.trim().replace(/^(["'])(.*)\1$/, "$2");
  }
  return props;
};

/** The frontmatter `tags:` list entries plus inline #tags, lowercase, once each. */
export const noteTags = (body: string): ReadonlyArray<string> => {
  const lines = body.split("\n");
  const end = lines[0]?.trim() === "---" ? lines.indexOf("---", 1) : -1;
  const start = lines.findIndex((line, index) => index < end && /^tags:\s*$/.test(line));
  const after = start === -1 ? [] : lines.slice(start + 1, end);
  const stop = after.findIndex((line) => !FRONTMATTER_TAG.test(line));
  const listed = (stop === -1 ? after : after.slice(0, stop)).map((line) =>
    line.replace(FRONTMATTER_TAG, "$1").trim(),
  );
  const inline = [...body.matchAll(INLINE_TAG)].map((m) => m[1]!).filter((t) => !HEX.test(t));
  return [...new Set([...listed, ...inline].map((tag) => tag.toLowerCase()))];
};

/** Rewrites [[Old]], [[Old|alias]] and [[Old#heading]] to point at the new title. */
export const renameNoteLinks = (body: string, oldTitle: string, newTitle: string): string => {
  const escaped = oldTitle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return body.replace(new RegExp(`\\[\\[\\s*${escaped}\\s*(?=[\\]|#])`, "gi"), `[[${newTitle}`);
};

/** The lines of `body` that link `title`, without list markers. */
export const noteLinkLines = (body: string, title: string): ReadonlyArray<string> =>
  body
    .split("\n")
    .filter((line) => noteLinks(line).includes(title.toLowerCase()))
    .map((line) => line.replace(/^\s*(?:[-*+]|\d+[.)])\s+/, "").trim());
