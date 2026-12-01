// Adapted from Alek Notes, src/lib/tags.ts
// Popup dei #tag alla Tana/Logseq: mentre scrivi "#boo" propone i tag già usati nel vault.
// Stessa regola di TAG_RE: "#" a inizio riga o dopo uno spazio, così URL e "a#b" non aprono il popup.
import { CODE_RE, TAG_RE } from "./nodeType.ts";
import { TYPE_PRIORITY } from "./records.ts";

export interface TagQuery {
  /** Index of the "#" in the text. */
  readonly start: number;
  /** What follows the "#" up to the caret (may be empty). */
  readonly query: string;
}

export interface TagOption {
  readonly tag: string;
  /** "New tag …": the query itself, not used anywhere yet. */
  readonly isNew: boolean;
}

const QUERY_RE = /(?:^|\s)#([\p{L}][\p{L}\d_-]*)?$/u;
// "#a1a1aa" is a colour, not a tag: all hex with at least one digit.
const HEX_RE = /^(?=.*\d)[0-9a-f]{3,8}$/i;
const MAX_OPTIONS = 8;

export const isHexColor = (tag: string) => HEX_RE.test(tag);

/** The #tag being typed right before the caret, or null. */
export function tagQuery(text: string, caret: number): TagQuery | null {
  const match = QUERY_RE.exec(text.slice(0, caret));
  if (!match) return null;
  const query = match[1] ?? "";
  return { start: caret - query.length - 1, query };
}

/**
 * Supertags, then the inline #tags of `texts`, then `topics`; first spelling wins, case-insensitive.
 * Quack's index has no bodies: callers pass the open note's text and the vault's topics.
 */
export function collectTags(texts: readonly string[], topics: readonly string[] = []): string[] {
  const seen = new Map<string, string>();
  const add = (tag: string) => {
    if (!isHexColor(tag) && !seen.has(tag.toLowerCase())) seen.set(tag.toLowerCase(), tag);
  };
  TYPE_PRIORITY.forEach(add);
  for (const text of texts) {
    for (const match of text.replace(CODE_RE, "").matchAll(TAG_RE)) add(match[1]!);
  }
  topics.forEach(add);
  return [...seen.values()];
}

/** Prefix matches first, then "contains"; plus "New tag" when the query is not a tag yet. */
export function tagOptions(tags: readonly string[], query: string): TagOption[] {
  const q = query.toLowerCase();
  const prefix = tags.filter((tag) => tag.toLowerCase().startsWith(q));
  const inside = tags.filter(
    (tag) => !tag.toLowerCase().startsWith(q) && tag.toLowerCase().includes(q),
  );
  const found = [...prefix, ...inside].slice(0, MAX_OPTIONS).map((tag) => ({ tag, isNew: false }));
  const exists = tags.some((tag) => tag.toLowerCase() === q);
  return q && !exists ? [...found, { tag: query, isNew: true }] : found;
}

/**
 * Put `tag` in place of the typed "#query". Default (like Tana and setBlockType): the tag
 * moves to the end of the node and the caret stays in the text; `inline` keeps it where it was typed.
 */
export function applyTag(
  text: string,
  q: TagQuery,
  caret: number,
  tag: string,
  inline: boolean,
): { readonly text: string; readonly caret: number } {
  const after = text.slice(caret).replace(/^\s+/, "");
  if (inline) {
    const head = `${text.slice(0, q.start)}#${tag} `;
    return { text: head + after, caret: head.length };
  }
  const before = text.slice(0, q.start).replace(/\s+$/, "");
  const rest = [before, after].filter(Boolean).join(" ");
  const has = [...rest.matchAll(TAG_RE)].some(
    (match) => match[1]!.toLowerCase() === tag.toLowerCase(),
  );
  return { text: has ? rest : `${rest}${rest ? " " : ""}#${tag}`, caret: before.length };
}
