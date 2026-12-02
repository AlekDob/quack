// The markdown Alek Notes renders (it used `marked`), parsed to tokens that React renders as elements:
// no HTML strings, so text from agents can never run in the page. Raw HTML stays plain text.
// ponytail: inline marks, links and the block kinds notes use; tables and nested lists show as text.
import { parseMentionHref, type MentionRef } from "./mentions";

export type Inline =
  | { readonly kind: "text"; readonly text: string }
  | { readonly kind: "code"; readonly text: string }
  | { readonly kind: "wiki"; readonly title: string; readonly label: string }
  | { readonly kind: "link"; readonly href: string; readonly label: string }
  | { readonly kind: "mention"; readonly ref: MentionRef; readonly label: string }
  | { readonly kind: "tag"; readonly tag: string }
  | { readonly kind: "strong" | "em" | "del"; readonly children: readonly Inline[] }
  | { readonly kind: "break" };

export type MdBlock =
  | { readonly kind: "heading"; readonly level: number; readonly text: string }
  | { readonly kind: "code"; readonly text: string }
  | { readonly kind: "quote"; readonly text: string }
  | { readonly kind: "hr" }
  | { readonly kind: "paragraph"; readonly text: string };

const INLINE_RE = new RegExp(
  [
    /`([^`\n]+)`/.source,
    /\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|([^\]]+))?\]\]/.source,
    /\[([^\]]+)\]\(([^)\s]+)\)/.source,
    /(https?:\/\/[^\s<>()]+)/.source,
    /\*\*(.+?)\*\*|__(.+?)__/.source,
    /~~(.+?)~~/.source,
    /\*([^*\s][^*]*?)\*|(?<![\p{L}\d])_([^_\s][^_]*?)_(?![\p{L}\d])/u.source,
    /(\n)/.source,
  ].join("|"),
  "gu",
);
const SAFE_HREF = /^(https?:|mailto:)/i;

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  for (const match of text.matchAll(INLINE_RE)) {
    const at = match.index ?? 0;
    if (at > last) out.push(...textWithTags(text.slice(last, at), last === 0));
    out.push(...inlineFromMatch(match));
    last = at + match[0].length;
  }
  if (last < text.length) out.push(...textWithTags(text.slice(last), last === 0));
  return out;
}

// Same rule as TAG_RE: "#" at the start or after a space, so "a#b" and URL anchors stay text.
const TAG_IN_TEXT = /(^|\s)#([\p{L}][\p{L}\d_-]*)/gu;

/** Plain text with its #tags as tokens; `lineStart`: nothing came before it on the line. */
function textWithTags(text: string, lineStart: boolean): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  for (const match of text.matchAll(TAG_IN_TEXT)) {
    const at = match.index ?? 0;
    const [whole, space = "", tag = ""] = match;
    // Right after a link or mark ("[x](y)#z") the "#" is glued to it, not a tag.
    if (at === 0 && !space && !lineStart) continue;
    if (at + space.length > last)
      out.push({ kind: "text", text: text.slice(last, at + space.length) });
    out.push({ kind: "tag", tag });
    last = at + whole.length;
  }
  if (last < text.length) out.push({ kind: "text", text: text.slice(last) });
  return out;
}

function inlineFromMatch(m: RegExpMatchArray): Inline[] {
  if (m[1] !== undefined) return [{ kind: "code", text: m[1] }];
  if (m[2] !== undefined) return [wiki(m[2], m[3])];
  if (m[4] !== undefined && m[5] !== undefined) return [link(m[5], m[4], m[0])];
  if (m[6] !== undefined) return autolink(m[6]);
  const strong = m[7] ?? m[8];
  if (strong !== undefined) return [{ kind: "strong", children: parseInline(strong) }];
  if (m[9] !== undefined) return [{ kind: "del", children: parseInline(m[9]) }];
  const em = m[10] ?? m[11];
  if (em !== undefined) return [{ kind: "em", children: parseInline(em) }];
  return [{ kind: "break" }];
}

function wiki(title: string, alias: string | undefined): Inline {
  const clean = title.trim();
  return { kind: "wiki", title: clean, label: (alias ?? clean).trim() };
}

/** Links that are not http, mailto or a Quack mention (javascript:, data:) stay text. */
function link(href: string, label: string, raw: string): Inline {
  const mention = parseMentionHref(href);
  if (mention) return { kind: "mention", ref: mention, label: label.replace(/^@/, "") };
  return SAFE_HREF.test(href) ? { kind: "link", href, label } : { kind: "text", text: raw };
}

/** A bare URL shows a readable title; trailing punctuation stays out of the link. */
function autolink(raw: string): Inline[] {
  const href = raw.replace(/[.,;:!?]+$/, "");
  const tail = raw.slice(href.length);
  const parts: Inline[] = [{ kind: "link", href, label: humanTitleFromUrl(href) }];
  return tail ? [...parts, { kind: "text", text: tail }] : parts;
}

const FENCE_RE = /^\s*(```|~~~)/;
const HEADING_RE = /^(#{1,6})\s+(.*)$/;

/** Block kinds of a raw (non-list) block: headings, fenced code, quotes, rules, paragraphs. */
export function parseMarkdownBlocks(text: string): MdBlock[] {
  const out: MdBlock[] = [];
  const lines = text.split("\n");
  let paragraphOpen = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? "";
    if (FENCE_RE.test(line)) {
      const end = closingFence(lines, i);
      out.push({ kind: "code", text: lines.slice(i + 1, end).join("\n") });
      i = end;
    }
    paragraphOpen =
      !FENCE_RE.test(line) && line.trim() !== "" && pushLine(out, line, paragraphOpen);
  }
  return out;
}

function closingFence(lines: readonly string[], open: number): number {
  const end = lines.findIndex((line, i) => i > open && FENCE_RE.test(line));
  return end === -1 ? lines.length : end;
}

/** Consecutive text lines join one paragraph (breaks kept, like marked's `breaks`); true if one is open. */
function pushLine(out: MdBlock[], line: string, paragraphOpen: boolean): boolean {
  const block = lineBlock(line);
  const prev = out.at(-1);
  if (block.kind === "paragraph" && paragraphOpen && prev?.kind === "paragraph") {
    out[out.length - 1] = { kind: "paragraph", text: `${prev.text}\n${line}` };
  } else out.push(block);
  return block.kind === "paragraph";
}

function lineBlock(line: string): MdBlock {
  const heading = HEADING_RE.exec(line);
  if (heading) return { kind: "heading", level: heading[1]?.length ?? 1, text: heading[2] ?? "" };
  if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) return { kind: "hr" };
  if (/^\s*>/.test(line)) return { kind: "quote", text: line.replace(/^\s*>\s?/, "") };
  return { kind: "paragraph", text: line };
}

const LINK_ONLY_RE = /^\s*\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|[^\]]+)?\]\]\s*$/;

/** A block that is only one [[link]] stands for that note, Logseq-style: its title, or null. */
export const linkOnlyTitle = (text: string): string | null =>
  LINK_ONLY_RE.exec(text)?.[1]?.trim() || null;

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

const SOCIAL: ReadonlyArray<readonly [RegExp, (m: RegExpExecArray) => string]> = [
  [/^(?:x|twitter)\.com\/([^/]+)\/status\//, (m) => `@${m[1]} · X`],
  [/^threads\.(?:net|com)\/@?([^/]+)\/post\//, (m) => `@${m[1]} · Threads`],
  [/^instagram\.com\/(?:p|reel)\//, () => "Instagram"],
  [/^linkedin\.com\/posts\/([a-z0-9-]+?)[-_]/, (m) => `${m[1]} · LinkedIn`],
  [/^linkedin\.com\/in\/([^/]+)/, (m) => `${m[1]} · LinkedIn`],
  [/^(?:youtube\.com\/watch|youtu\.be\/)/, () => "YouTube"],
  [/^(?:x\.com|twitter\.com|instagram\.com|threads\.net)\/@?([^/]+)$/, (m) => `@${m[1]}`],
];

/** Readable title of a URL without a network call: a social label, else the last useful slug. */
export function humanTitleFromUrl(url: string): string {
  const host = hostOf(url);
  if (!host) return url;
  const path = new URL(url).pathname.replace(/\/+$/, "");
  for (const [re, label] of SOCIAL) {
    const m = re.exec(`${host}${path}`);
    if (m) return label(m);
  }
  const segment = path
    .split("/")
    .filter(Boolean)
    .toReversed()
    .find((s) => /[a-z]{3,}/i.test(s));
  return segment ? slugTitle(segment) || host : host;
}

function slugTitle(segment: string): string {
  let decoded = segment;
  try {
    decoded = decodeURIComponent(segment);
  } catch {
    // A broken %-escape: the raw slug is still readable.
  }
  const words = decoded
    .replace(/\.(html?|php|aspx?)$/i, "")
    .replace(/^\d+[-_]/, "")
    .replace(/[-_+]+/g, " ")
    .trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "";
}
