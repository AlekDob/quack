// Pure helpers on a note's markdown, ported from Alek Notes (src/lib/{frontmatter,wiki,topics,
// records}.ts, src/lib/agentNote.ts) so both vaults read the same files the same way.
import * as DateTime from "effect/DateTime";

const FENCE = "---";
const PROP_LINE = /^([A-Za-zÀ-ÿ0-9_-]+):\s?(.*)$/;
const LIST_ITEM = /^\s+-\s+(.*)$/;
const WIKI_LINK = /\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|[^\]]+)?\]\]/g;

/** Lower case without accents, for search the way Alek Notes' findNotes matches. */
export const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export const titleFromPath = (path: string) =>
  (path.split("/").pop() ?? path).replace(/\.md$/i, "");

export interface Frontmatter {
  readonly props: Readonly<Record<string, string>>;
  /** The markdown after the frontmatter (the whole body when there is none). */
  readonly content: string;
  /** Raw lines between the fences, kept verbatim. */
  readonly lines: ReadonlyArray<string>;
}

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

// YAML reads [[x]] as a nested list and "a: b" as a map: those values are quoted.
export const quote = (value: string) =>
  /^[[{#&*!|>'"%@`-]|: | #|:$/.test(value) ? JSON.stringify(value) : value;

export function parseFrontmatter(body: string): Frontmatter {
  const lines = body.split("\n");
  const end = lines[0]?.trim() === FENCE ? lines.indexOf(FENCE, 1) : -1;
  if (end === -1) return { props: {}, content: body, lines: [] };
  const inner = lines.slice(1, end);
  const props: Record<string, string> = {};
  for (const line of inner) {
    const match = PROP_LINE.exec(line);
    if (match) props[match[1]!.toLowerCase()] = unquote(match[2]!.trim());
  }
  return { props, content: lines.slice(end + 1).join("\n"), lines: inner };
}

export const joinFrontmatter = (lines: ReadonlyArray<string>, content: string) =>
  lines.length === 0
    ? content.replace(/^\n/, "")
    : `${FENCE}\n${lines.join("\n")}\n${FENCE}\n${content}`;

export const buildFrontmatter = (props: Readonly<Record<string, string>>, content: string) =>
  joinFrontmatter(
    Object.entries(props)
      .filter(([, value]) => value.trim() !== "")
      .map(([key, value]) => `${key}: ${quote(value.trim())}`),
    content,
  );

/** Every entry of a frontmatter list (`key: [a, b]`, `key: a, b` or a YAML "  - a" list). */
export function frontmatterList(lines: ReadonlyArray<string>, key: string): Array<string> {
  const at = lines.findIndex((line) => PROP_LINE.exec(line)?.[1]?.toLowerCase() === key);
  if (at < 0) return [];
  const inline = unquote((PROP_LINE.exec(lines[at]!)?.[2] ?? "").trim())
    .replace(/^\[|\]$/g, "")
    .split(",");
  const items: Array<string> = [];
  for (let index = at + 1; index < lines.length; index++) {
    const item = LIST_ITEM.exec(lines[index]!);
    if (item === null) break;
    items.push(item[1]!);
  }
  return [...inline, ...items].map((value) => unquote(value.trim())).filter(Boolean);
}

/** '"#Design system"' → 'design-system': one spelling per topic. */
export const cleanTopic = (topic: string) =>
  topic
    .trim()
    .replace(/^["']|["']$/g, "")
    .replace(/^#/, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-");

// Supertags and their folders (Alek Notes' records.ts), most structural first.
const SUPERTAG_FOLDERS = {
  Project: "Progetti",
  Human: "Persone",
  Info: "Info",
  Tool: "Cose",
  Bookmark: "Fonti",
  Task: "Task",
  Routine: "Routine",
} as const;
export type Supertag = keyof typeof SUPERTAG_FOLDERS;
export const SUPERTAGS = Object.keys(SUPERTAG_FOLDERS) as ReadonlyArray<Supertag>;
const LEGACY_NAMES: Readonly<Record<string, string>> = {
  progetto: "project",
  persona: "human",
  riferimento: "bookmark",
};

/** "Tool", "#tool" or "Tool, #Human" → one supertag (the most structural), or null. */
export function asSupertag(value: string | undefined): Supertag | null {
  const found = (value ?? "")
    .split(/[\s,]+/)
    .map((word) => word.replace(/^#/, "").toLowerCase())
    .map((word) => LEGACY_NAMES[word] ?? word);
  return SUPERTAGS.find((tag) => found.includes(tag.toLowerCase())) ?? null;
}

/** Topics (`tags:`) of a note; type names are left out, the type already says that. */
export const noteTopics = (frontmatter: Frontmatter) => [
  ...new Set(
    frontmatterList(frontmatter.lines, "tags")
      .map(cleanTopic)
      .filter((topic) => topic !== "" && asSupertag(topic) === null),
  ),
];

/** A file-system safe name that still reads like a title. */
export const safeFileName = (title: string) =>
  title
    .replace(/[\\/:*?"<>|#^[\]]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80) || "Senza titolo";

/** `base.md`, or `base 2.md` and up when the path is taken (`taken` holds lower-case paths). */
export function freePath(base: string, taken: ReadonlySet<string>): string {
  let path = `${base}.md`;
  for (let index = 2; taken.has(path.toLowerCase()); index++) path = `${base} ${index}.md`;
  return path;
}

export const supertagFolder = (tag: Supertag) => SUPERTAG_FOLDERS[tag];

export function extractWikiLinks(body: string): Array<string> {
  const titles = new Set<string>();
  for (const match of body.matchAll(WIKI_LINK)) {
    const title = match[1]!.trim();
    if (title !== "") titles.add(title);
  }
  return [...titles];
}

export const linksTo = (body: string, title: string) =>
  extractWikiLinks(body).some((link) => link.toLowerCase() === title.toLowerCase());

/** Rewrites [[Old]], [[Old|alias]] and [[Old#heading]] to the new title. */
export function renameWikiLinks(body: string, oldTitle: string, newTitle: string): string {
  const escaped = oldTitle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return body.replace(new RegExp(`\\[\\[\\s*${escaped}\\s*(?=[\\]|#])`, "gi"), `[[${newTitle}`);
}

/** Same URL = same memory: lower-case host, no hash, no trailing slash. Null if not http(s). */
export function normalizeUrl(raw: string): string | null {
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return `${url.protocol}//${url.host.toLowerCase()}${url.pathname.replace(/\/+$/, "")}${url.search}`;
  } catch {
    return null;
  }
}

const ROME = DateTime.zoneMakeNamedUnsafe("Europe/Rome");

/** The journal's day in Italy, whatever the server's time zone: "2026-10-18". */
export const romeDayId = (millis: number) =>
  DateTime.formatIsoDate(DateTime.setZone(DateTime.makeUnsafe(millis), ROME));

export const dailyPath = (day: string) => `Daily/${day}.md`;

/** Today's daily with `- [[title]]` at the end, so what agents save shows up in the journal. */
export function linkInDaily(dailyBody: string | undefined, day: string, title: string): string {
  const lines = (dailyBody ?? `# ${day}\n`).trimEnd().split("\n");
  // The template ends with an empty bullet: reuse it instead of leaving a blank block above.
  if (/^-\s*$/.test(lines.at(-1) ?? "")) lines.pop();
  const head = lines.join("\n").trimEnd();
  const separator = /^\s*[-*+]\s/.test(head.split("\n").at(-1) ?? "") ? "\n" : "\n\n";
  return `${head}${separator}- [[${title}]]\n`;
}

/** Compact text for agents: title and path, type · #tags · date, then the body (capped). */
export function formatNote(note: { path: string; body: string; updatedAt: number }, max = 1500) {
  const frontmatter = parseFrontmatter(note.body);
  const meta = [
    asSupertag(frontmatter.props.tipo),
    ...frontmatterList(frontmatter.lines, "tags").map((tag) => `#${tag}`),
    DateTime.formatIso(DateTime.makeUnsafe(note.updatedAt)).slice(0, 10),
  ]
    .filter(Boolean)
    .join(" · ");
  const content = frontmatter.content.trim();
  return [
    `## ${titleFromPath(note.path)} (${note.path})`,
    meta,
    frontmatter.props.url,
    content.length > max ? `${content.slice(0, max)}…` : content,
  ]
    .filter(Boolean)
    .join("\n");
}
