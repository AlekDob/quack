// Adapted from Alek Notes, src/lib/search.ts
// Deterministic search: normalized text plus explicit filters. Syntax: free words, "tipo:Tool" or
// "#Tool", "#design" or "topic:design" (topics, every one must match).
import { asSupertag, type Supertag } from "./records.ts";
import { cleanTopic } from "./topics.ts";

export interface SearchQuery {
  readonly terms: readonly string[];
  readonly tipo: Supertag | null;
  readonly topics: readonly string[];
}

/** Lowercase + strip accents, so "perché" matches "perche". */
export const normalize = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function parseQuery(q: string): SearchQuery {
  const terms: string[] = [];
  const topics: string[] = [];
  let tipo: Supertag | null = null;
  for (const raw of q.trim().split(/\s+/).filter(Boolean)) {
    const [key = "", value = ""] = raw.includes(":") ? raw.split(/:(.*)/) : ["", raw];
    const tag = raw.startsWith("#") ? asSupertag(raw) : null;
    if (tag) tipo = tag;
    else if (key.toLowerCase() === "tipo" && asSupertag(value)) tipo = asSupertag(value);
    else if (key.toLowerCase() === "topic" && cleanTopic(value)) topics.push(cleanTopic(value));
    else if (raw.startsWith("#") && cleanTopic(raw)) topics.push(cleanTopic(raw));
    else terms.push(normalize(raw.replace(/^#/, "")));
  }
  return { terms, tipo, topics };
}

/** One readable line around the first match (or the first real line). */
export function makeSnippet(content: string, term?: string): string {
  const lines = content.split("\n").map(cleanLine).filter(Boolean);
  const line = (term && lines.find((text) => normalize(text).includes(term))) || lines[0] || "";
  if (line.length <= 140 || !term) return line.slice(0, 140);
  const at = Math.max(0, normalize(line).indexOf(term) - 50);
  return `${at > 0 ? "…" : ""}${line.slice(at, at + 140)}…`;
}

const cleanLine = (line: string) =>
  line
    .replace(/^\s*(?:[-*+]|\d+[.)])\s+(?:\[[ x]\]\s+)?/, "")
    .replace(/^#+\s+/, "")
    .replace(
      /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g,
      (_match, title: string, alias?: string) => alias ?? title,
    )
    .replace(/[*_`]/g, "")
    .trim();

/**
 * Alek Notes' ranking on what the server returns (title and the start of the text): title over
 * body, an exact title first. The server already checked every word is somewhere in the note.
 */
export function scoreHit(title: string, excerpt: string, terms: readonly string[]): number {
  const name = normalize(title);
  const body = normalize(excerpt);
  let score = 1;
  for (const term of terms)
    score += Math.max(
      1,
      (name.includes(term) ? 10 : 0) +
        (name.startsWith(term) ? 5 : 0) +
        (body.includes(term) ? 1 : 0),
    );
  if (terms.length > 0 && name === terms.join(" ")) score += 20;
  return score;
}
