// "@" in a block mentions a project of any linked environment or a Papero. The note keeps plain
// markdown, `[@Kyron](quack:project/<environmentId>:<projectId>)`, so other editors still read it.

export type MentionRef =
  | { readonly kind: "project"; readonly environmentId: string; readonly projectId: string }
  | { readonly kind: "papero"; readonly paperoId: string };

export interface MentionOption {
  readonly ref: MentionRef;
  readonly label: string;
  /** Second line: the project's machine, or "Papero". */
  readonly detail: string;
}

export interface MentionQuery {
  /** Index of the "@" in the text. */
  readonly start: number;
  /** What follows the "@" up to the caret (may be empty). */
  readonly query: string;
}

// Needs a space or the line start before "@", so emails ("a@b.it") never open the menu.
const QUERY_RE = /(?:^|\s)@([^\s@[\]()]*)$/u;
const HREF_RE = /^quack:(project|papero)\/(.+)$/;
const MAX_OPTIONS = 8;

/** The @mention being typed right before the caret, or null. */
export function mentionQuery(text: string, caret: number): MentionQuery | null {
  const match = QUERY_RE.exec(text.slice(0, caret));
  if (!match) return null;
  const query = match[1] ?? "";
  return { start: caret - query.length - 1, query };
}

/** Prefix matches first, then "contains", on the label. */
export function mentionOptions(
  options: ReadonlyArray<MentionOption>,
  query: string,
): MentionOption[] {
  const q = query.toLowerCase();
  const label = (o: MentionOption) => o.label.toLowerCase();
  const prefix = options.filter((o) => label(o).startsWith(q));
  const inside = options.filter((o) => !label(o).startsWith(q) && label(o).includes(q));
  return [...prefix, ...inside].slice(0, MAX_OPTIONS);
}

export function mentionHref(ref: MentionRef): string {
  return ref.kind === "project"
    ? `quack:project/${ref.environmentId}:${ref.projectId}`
    : `quack:papero/${ref.paperoId}`;
}

/** The mention a `quack:` href points at, or null for any other href. */
export function parseMentionHref(href: string): MentionRef | null {
  const match = HREF_RE.exec(href);
  if (!match?.[2]) return null;
  if (match[1] === "papero") return { kind: "papero", paperoId: match[2] };
  const split = match[2].indexOf(":");
  if (split <= 0 || split === match[2].length - 1) return null;
  return {
    kind: "project",
    environmentId: match[2].slice(0, split),
    projectId: match[2].slice(split + 1),
  };
}

/** Puts the mention link in place of the typed "@query", followed by a space for the caret. */
export function applyMention(text: string, q: MentionQuery, caret: number, option: MentionOption) {
  // Brackets would end the markdown label early.
  const label = option.label.replace(/[[\]]/g, "");
  const head = `${text.slice(0, q.start)}[@${label}](${mentionHref(option.ref)}) `;
  const after = text.slice(caret).replace(/^\s+/, "");
  return { text: head + after, caret: head.length };
}
