// While you type "[[Kyr" the popup offers the notes of the vault; a title that is not a note yet
// stays offered as a new note, since a click on a [[link]] to a missing note creates it.
import type { InlineQuery } from "../useInlinePicker";

export interface WikiOption {
  readonly title: string;
  /** The typed title, not a note yet. */
  readonly isNew: boolean;
}

// Stops at "]", "|", "#" and new lines: past them the user is writing the alias or heading.
const QUERY_RE = /\[\[([^\][|#\n]*)$/u;
const MAX_OPTIONS = 8;

/** The [[title being typed right before the caret, or null. */
export function wikiQuery(text: string, caret: number): InlineQuery | null {
  const match = QUERY_RE.exec(text.slice(0, caret));
  if (!match) return null;
  const query = match[1] ?? "";
  return { start: caret - query.length - 2, query };
}

/** Prefix matches first, then "contains"; plus the typed title when no note has it. */
export function wikiOptions(titles: readonly string[], query: string): WikiOption[] {
  const q = query.trim().toLowerCase();
  const prefix = titles.filter((t) => t.toLowerCase().startsWith(q));
  const inside = titles.filter(
    (t) => !t.toLowerCase().startsWith(q) && t.toLowerCase().includes(q),
  );
  const found = [...prefix, ...inside]
    .slice(0, MAX_OPTIONS)
    .map((title) => ({ title, isNew: false }));
  const exists = titles.some((t) => t.toLowerCase() === q);
  return q && !exists ? [...found, { title: query.trim(), isNew: true }] : found;
}

/** Puts `[[title]]` in place of the typed "[[query", eating a "]]" the user already closed. */
export function applyWiki(text: string, q: InlineQuery, caret: number, option: WikiOption) {
  const head = `${text.slice(0, q.start)}[[${option.title}]]`;
  const after = text.slice(caret).replace(/^\]\]/, "");
  const spaced = after.startsWith(" ") ? after : ` ${after}`;
  return { text: head + spaced, caret: head.length + 1 };
}
