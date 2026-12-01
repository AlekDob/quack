// Adapted from Alek Notes, src/lib/markdown.ts
// Agent-written notes: raw HTML shows as text, only http(s), mailto and internal hrefs survive.
// ponytail: small renderer instead of `marked` (no new dependency); add a parser for tables.
import { humanTitleFromUrl } from "./links.ts";
import { nodeStyle } from "./nodeType.ts";
import { newNoteTarget, noteTarget, searchTarget, type NotesSearch } from "./routes.ts";
import { isHexColor } from "./tags.ts";
import { cleanTopic } from "./topics.ts";
import { topicColor } from "./typeColors.ts";
import { findNoteByTitle, type Vault, type VaultNote } from "./vault.ts";

const INLINE_TOKEN =
  /(`[^`\n]*`)|\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|([^\]]+))?\]\]|\[([^\]]+)\]\(([^)\s]+)\)|(https?:\/\/[^\s<>()]+)/g;
const SAFE_HREF = /^(https?:|mailto:)/i;

function escapeHtml(text: string) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Bold, strike and italic on already escaped text; line breaks become <br> (marked's `breaks`). */
const marks = (escaped: string) =>
  escaped
    .replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>")
    .replace(/__([^_\n]+)__/g, "<strong>$1</strong>")
    .replace(/~~([^~\n]+)~~/g, "<del>$1</del>")
    .replace(/(^|[^*\w])\*([^*\n]+)\*(?!\*)/g, "$1<em>$2</em>")
    .replace(/(^|[^_\w])_([^_\n]+)_(?![_\w])/g, "$1<em>$2</em>")
    .replace(/\n/g, "<br>");

/** A [[link]] is a node: a dot with the target's supertag, like every other node. */
function wikiLink(vault: Vault, title: string, alias: string | undefined) {
  const label = marks(escapeHtml((alias ?? title).trim()));
  const note = findNoteByTitle(vault, title);
  if (!note) return `<a href="#wiki-new:${encodeURIComponent(title.trim())}">${label}</a>`;
  const style = nodeStyle(note.supertag);
  return `<a href="#wiki:${encodeURIComponent(note.path)}" data-n="node-link" data-shape="${style.shape}" style="--dot:${style.color}">${label}</a>`;
}

function externalLink(href: string, label: string) {
  const safe = SAFE_HREF.test(href) ? escapeHtml(href) : "#";
  return `<a href="${safe}">${marks(escapeHtml(label))}</a>`;
}

// Same rule as TAG_RE: after a space or at the start, so "a#b" and URLs stay text.
const INLINE_TAG = /(^|\s)#([\p{L}][\p{L}\d_-]*)/gu;

/** Plain text with its #tags as topic chips; `atStart`: the text begins the line, not after a token. */
function plain(text: string, atStart: boolean) {
  let html = "";
  let at = 0;
  for (const match of text.matchAll(INLINE_TAG)) {
    const [whole, space, tag] = match;
    if (isHexColor(tag!) || (match.index === 0 && !space && !atStart)) continue;
    html += marks(escapeHtml(text.slice(at, match.index) + space));
    html += `<a href="#tag:${encodeURIComponent(tag!)}" data-n="topic inline-tag" style="--topic:${topicColor(cleanTopic(tag!))}">#${escapeHtml(tag!)}</a>`;
    at = match.index + whole.length;
  }
  return html + marks(escapeHtml(text.slice(at)));
}

/** One line (or block) of inline markdown with [[links]], as HTML. */
export function renderInline(text: string, vault: Vault): string {
  let html = "";
  let at = 0;
  for (const match of text.matchAll(INLINE_TOKEN)) {
    html += plain(text.slice(at, match.index), at === 0);
    const [whole, code, title, alias, label, href, url] = match;
    if (code) html += `<code>${escapeHtml(code.slice(1, -1))}</code>`;
    else if (title) html += wikiLink(vault, title, alias);
    else if (label && href) html += externalLink(href, label);
    // Bare URL → human title instead of a raw (often truncated) social link.
    else if (url) html += externalLink(url, humanTitleFromUrl(url));
    at = match.index + whole.length;
  }
  return html + plain(text.slice(at), at === 0);
}

const HEADING = /^(#{1,6})\s+(.*)$/;
const FENCE = /^\s*(```|~~~)/;

/** Raw blocks (headings, paragraphs, quotes, code) as HTML. */
export function renderMarkdown(body: string, vault: Vault): string {
  const out: string[] = [];
  let paragraph: string[] = [];
  let code: string[] | null = null;
  const flush = () => {
    if (paragraph.length > 0) out.push(`<p>${renderInline(paragraph.join("\n"), vault)}</p>`);
    paragraph = [];
  };
  for (const line of body.split("\n")) {
    if (code !== null) {
      if (FENCE.test(line)) {
        out.push(`<pre><code>${escapeHtml(code.join("\n"))}</code></pre>`);
        code = null;
      } else code.push(line);
      continue;
    }
    if (line.trim() && !isBlockStart(line)) {
      paragraph.push(line);
      continue;
    }
    flush();
    if (FENCE.test(line)) code = [];
    else if (line.trim()) out.push(blockHtml(line, vault));
  }
  flush();
  if (code !== null) out.push(`<pre><code>${escapeHtml(code.join("\n"))}</code></pre>`);
  return out.join("");
}

const QUOTE = /^>\s?/;
const RULE = /^\s*([-*_])(\s*\1){2,}\s*$/;
const isBlockStart = (line: string) =>
  FENCE.test(line) || HEADING.test(line) || QUOTE.test(line) || RULE.test(line);

/** A one-line block: heading, quote line or rule. */
function blockHtml(line: string, vault: Vault) {
  const heading = HEADING.exec(line);
  if (heading) {
    const level = heading[1]!.length;
    return `<h${level}>${renderInline(heading[2]!, vault)}</h${level}>`;
  }
  if (QUOTE.test(line))
    return `<blockquote><p>${renderInline(line.replace(QUOTE, ""), vault)}</p></blockquote>`;
  return "<hr>";
}

const LINK_ONLY_RE = /^\s*\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|[^\]]+)?\]\]\s*$/;

/**
 * A block that is only one [[link]] stands for that note (Logseq-style reference): one dot with
 * the note's type, and the bullet opens it. Target + note, or null for any other block.
 */
export function linkOnlyTarget(
  text: string,
  vault: Vault,
): {
  readonly to: NotesSearch;
  readonly note: VaultNote | undefined;
  readonly title: string;
} | null {
  const title = LINK_ONLY_RE.exec(text)?.[1]?.trim();
  if (!title) return null;
  const note = findNoteByTitle(vault, title);
  return { title, note, to: note ? noteTarget(note.path) : newNoteTarget(title) };
}

/** Target of a clicked internal href, or null for normal/external links. */
export function wikiHrefToTarget(href: string): NotesSearch | null {
  if (href.startsWith("#wiki:")) return noteTarget(decodeURIComponent(href.slice(6)));
  if (href.startsWith("#wiki-new:")) return newNoteTarget(decodeURIComponent(href.slice(10)));
  if (href.startsWith("#tag:")) return searchTarget(`#${decodeURIComponent(href.slice(5))}`);
  return null;
}
