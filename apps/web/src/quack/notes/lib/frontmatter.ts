// Ported from Alek Notes (src/lib/frontmatter.ts), only the split the editor needs: the outliner
// edits the content, the frontmatter lines (tags, url, visibility of agents) stay byte for byte.
const FENCE = "---";

export interface Frontmatter {
  /** Markdown after the frontmatter (the whole body when there is none). */
  readonly content: string;
  /** Raw lines between the fences, or null. */
  readonly lines: readonly string[] | null;
}

export function parseFrontmatter(body: string): Frontmatter {
  const lines = body.split("\n");
  const end = lines[0]?.trim() === FENCE ? lines.indexOf(FENCE, 1) : -1;
  if (end === -1) return { content: body, lines: null };
  return { content: lines.slice(end + 1).join("\n"), lines: lines.slice(1, end) };
}

function joinFrontmatter(lines: readonly string[], content: string): string {
  if (lines.length === 0) return content.replace(/^\n/, "");
  return `${FENCE}\n${lines.join("\n")}\n${FENCE}\n${content}`;
}

/** Replaces the content and keeps the frontmatter as it is. */
export function withContent(body: string, content: string): string {
  const { lines } = parseFrontmatter(body);
  return lines ? joinFrontmatter(lines, content) : content;
}

const PROP_RE = /^([A-Za-zÀ-ÿ0-9_-]+):\s?(.*)$/;
const unquote = (value: string) => value.trim().replace(/^(["'])(.*)\1$/, "$2");

/** The frontmatter's `key: value` lines, keys in lower case. */
export function readProps(body: string): Readonly<Record<string, string>> {
  const props: Record<string, string> = {};
  for (const line of parseFrontmatter(body).lines ?? []) {
    const match = PROP_RE.exec(line);
    if (match) props[match[1]!.toLowerCase()] = unquote(match[2]!);
  }
  return props;
}

/** Sets `key: value` in the frontmatter (an empty value removes the line). */
export function setProp(body: string, key: string, value: string): string {
  const { lines, content } = parseFrontmatter(body);
  const kept = (lines ?? []).filter((line) => PROP_RE.exec(line)?.[1]?.toLowerCase() !== key);
  const at = (lines ?? []).findIndex((line) => PROP_RE.exec(line)?.[1]?.toLowerCase() === key);
  if (value !== "") kept.splice(at < 0 ? kept.length : at, 0, `${key}: ${value}`);
  return joinFrontmatter(kept, content);
}
