// Adapted from Alek Notes, src/lib/frontmatter.ts
// Record properties = the YAML frontmatter on top of the markdown, as "key: value" lines that
// Obsidian reads too. Lines we do not understand stay as they are.
import { joinFrontmatter, splitFrontmatter } from "@t3tools/shared/quackNotes";

const PROP_LINE = /^([A-Za-zÀ-ÿ0-9_-]+):\s?(.*)$/;

export interface Frontmatter {
  readonly props: Readonly<Record<string, string>>;
  /** Markdown after the frontmatter block (the whole body if there is none). */
  readonly content: string;
  /** Raw lines between the fences, kept verbatim for round-trip. */
  readonly lines: readonly string[];
}

export function parseFrontmatter(body: string): Frontmatter {
  const { lines, content } = splitFrontmatter(body);
  const props: Record<string, string> = {};
  for (const line of lines) {
    const match = PROP_LINE.exec(line);
    if (match) props[match[1]!.toLowerCase()] = unquote(match[2]!.trim());
  }
  return { props, content, lines };
}

/** Set (or remove with value '') one property, leaving every other line untouched. */
export function setProp(body: string, key: string, value: string): string {
  const { lines, content } = splitFrontmatter(body);
  const name = key.trim().toLowerCase();
  const next = [...lines];
  const index = next.findIndex((line) => PROP_LINE.exec(line)?.[1]?.toLowerCase() === name);
  const trimmed = value.trim();
  if (!trimmed) {
    if (index >= 0) next.splice(index, 1);
  } else if (index >= 0) next[index] = `${name}: ${quote(trimmed)}`;
  else next.push(`${name}: ${quote(trimmed)}`);
  return joinFrontmatter(next, content);
}

export function buildFrontmatter(props: Readonly<Record<string, string>>, content: string) {
  const lines = Object.entries(props)
    .filter(([, value]) => value.trim())
    .map(([key, value]) => `${key}: ${quote(value.trim())}`);
  return joinFrontmatter(lines, content);
}

// YAML reads [[x]] as a nested list and "a: b" as a map: quote those values.
const quote = (value: string) =>
  /^[[{#&*!|>'"%@`-]|: | #|:$/.test(value) ? JSON.stringify(value) : value;

function unquote(value: string): string {
  if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) {
    try {
      return String(JSON.parse(value));
    } catch {
      return value.slice(1, -1);
    }
  }
  if (value.length >= 2 && value.startsWith("'") && value.endsWith("'"))
    return value.slice(1, -1).replace(/''/g, "'");
  return value;
}
