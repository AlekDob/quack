// Ported from Alek Notes (src/lib/tags.ts): while you type "#boo" the popup offers the tags the
// vault already uses. Same rule as TAG_RE, so URLs and "a#b" never open it.
import { SUPERTAGS, TAG_RE } from "./nodeType";

export interface TagQuery {
  /** Index of the "#" in the text. */
  readonly start: number;
  /** What follows the "#" up to the caret (may be empty). */
  readonly query: string;
}

export interface TagOption {
  readonly tag: string;
  /** The query itself, not used anywhere yet. */
  readonly isNew: boolean;
}

const QUERY_RE = /(?:^|\s)#([\p{L}][\p{L}\d_-]*)?$/u;
// "#a1a1aa" is a colour, not a tag.
const HEX_RE = /^(?=.*\d)[0-9a-f]{3,8}$/i;
const MAX_OPTIONS = 8;

/** The #tag being typed right before the caret, or null. */
export function tagQuery(text: string, caret: number): TagQuery | null {
  const match = QUERY_RE.exec(text.slice(0, caret));
  if (!match) return null;
  const query = match[1] ?? "";
  return { start: caret - query.length - 1, query };
}

/** The supertags, then every tag the server indexed, first spelling wins, case-insensitive. */
export function collectTags(noteTags: ReadonlyArray<ReadonlyArray<string>>): string[] {
  const seen = new Map<string, string>();
  for (const tag of [...SUPERTAGS, ...noteTags.flat()]) {
    if (!HEX_RE.test(tag) && !seen.has(tag.toLowerCase())) seen.set(tag.toLowerCase(), tag);
  }
  return [...seen.values()];
}

/** Prefix matches first, then "contains"; plus a new tag when the query is not one yet. */
export function tagOptions(tags: readonly string[], query: string): TagOption[] {
  const q = query.toLowerCase();
  const prefix = tags.filter((t) => t.toLowerCase().startsWith(q));
  const inside = tags.filter((t) => !t.toLowerCase().startsWith(q) && t.toLowerCase().includes(q));
  const found = [...prefix, ...inside].slice(0, MAX_OPTIONS).map((tag) => ({ tag, isNew: false }));
  const exists = tags.some((t) => t.toLowerCase() === q);
  return q && !exists ? [...found, { tag: query, isNew: true }] : found;
}

/**
 * Puts `tag` in place of the typed "#query". By default (like Tana) the tag moves to the end of the
 * node and the caret stays in the text; `inline` keeps it where it was typed.
 */
export function applyTag(text: string, q: TagQuery, caret: number, tag: string, inline: boolean) {
  const after = text.slice(caret).replace(/^\s+/, "");
  if (inline) {
    const head = `${text.slice(0, q.start)}#${tag} `;
    return { text: head + after, caret: head.length };
  }
  const before = text.slice(0, q.start).replace(/\s+$/, "");
  const rest = [before, after].filter(Boolean).join(" ");
  const has = [...rest.matchAll(TAG_RE)].some((m) => m[1]?.toLowerCase() === tag.toLowerCase());
  return { text: has ? rest : `${rest}${rest ? " " : ""}#${tag}`, caret: before.length };
}
