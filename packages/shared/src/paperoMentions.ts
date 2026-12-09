// A Papero mention is a plain Markdown link, `[Duck: Mila](duck:<paperoId>)`, so a client that
// does not know it still shows "Duck: Mila".

const PAPERO_MENTION_PROTOCOL = "duck:";
const PAPERO_MENTION = /\[Duck: ((?:\\.|[^\\\]\n])*)\]\(duck:([^\s()]+)\)/g;

export interface PaperoMentionOccurrence {
  readonly paperoId: string;
  readonly name: string;
  readonly source: string;
  readonly start: number;
  readonly end: number;
}

export function formatPaperoMention(papero: { readonly id: string; readonly name: string }) {
  const name = papero.name.replace(/\s+/g, " ").replace(/[\\[\]]/g, "\\$&");
  return `[Duck: ${name}](${PAPERO_MENTION_PROTOCOL}${papero.id})`;
}

export function parsePaperoMentionHref(href: string): string | null {
  if (!href.startsWith(PAPERO_MENTION_PROTOCOL)) return null;
  const id = href.slice(PAPERO_MENTION_PROTOCOL.length);
  return /^[^\s()]+$/.test(id) ? id : null;
}

export function collectPaperoMentions(text: string): PaperoMentionOccurrence[] {
  if (!text.includes(`](${PAPERO_MENTION_PROTOCOL}`)) return [];
  return [...text.matchAll(PAPERO_MENTION)].map((match) => ({
    paperoId: match[2]!,
    name: match[1]!.replace(/\\(.)/g, "$1"),
    source: match[0],
    start: match.index,
    end: match.index + match[0].length,
  }));
}

/** Each mention as its name, for titles and other plain text. */
export function paperoMentionsToPlainText(text: string): string {
  let result = "";
  let cursor = 0;
  for (const mention of collectPaperoMentions(text)) {
    result += text.slice(cursor, mention.start) + mention.name;
    cursor = mention.end;
  }
  return result + text.slice(cursor);
}
