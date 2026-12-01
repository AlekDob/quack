// Adapted from Alek Notes, src/lib/records.ts
// Tana-style supertags: every type has a folder and its suggested fields.
import { buildFrontmatter } from "./frontmatter.ts";

export const SUPERTAGS = {
  Tool: { folder: "Cose", plural: "Tools", fields: ["url", "categoria", "stato"] },
  Human: { folder: "Persone", plural: "Humans", fields: ["ruolo", "azienda", "contatto"] },
  Project: { folder: "Progetti", plural: "Projects", fields: ["stato", "scadenza", "persone"] },
  Info: { folder: "Info", plural: "Info", fields: ["categoria"] },
  Bookmark: { folder: "Fonti", plural: "Bookmarks", fields: ["url", "fonte", "autore"] },
  // Planner tasks: the server indexes these notes (frontmatter `task_id`, `stato`, `scadenza`…).
  Task: { folder: "Task", plural: "Tasks", fields: ["stato", "scadenza", "progetto"] },
  Routine: { folder: "Routine", plural: "Routines", fields: ["stato", "progetto"] },
} as const;

export type Supertag = keyof typeof SUPERTAGS;

/** One rule when a node has several types: the most structural wins, never the written order. */
export const TYPE_PRIORITY: readonly Supertag[] = [
  "Project",
  "Human",
  "Info",
  "Tool",
  "Bookmark",
  "Task",
  "Routine",
];

const LEGACY_NAMES: Readonly<Record<string, string>> = {
  progetto: "project",
  persona: "human",
  riferimento: "bookmark",
};

/** "Tool", "#tool" or a list like "Tool, #Human" → one supertag (by TYPE_PRIORITY), or null. */
export function asSupertag(value: string | null | undefined): Supertag | null {
  const found = (value ?? "")
    .split(/[\s,]+/)
    .map((word) => word.replace(/^#/, "").toLowerCase())
    .map((word) => LEGACY_NAMES[word] ?? word);
  return TYPE_PRIORITY.find((type) => found.includes(type.toLowerCase())) ?? null;
}

/** Body of a fresh record: frontmatter + one empty block ready for writing. */
export const recordBody = (type: Supertag, props: Readonly<Record<string, string>> = {}) =>
  buildFrontmatter({ tipo: type, ...props }, "\n- ");

/** File-system safe name that still reads like a human title. */
export const safeFileName = (title: string, fallback: string) =>
  title
    .replace(/[\\/:*?"<>|#^[\]]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80) || fallback;

/** A free path for a new note in `folder`: "Cose/Titolo.md", then "Cose/Titolo 2.md". */
export function freePath(
  folder: string,
  title: string,
  taken: ReadonlySet<string>,
  fallback: string,
) {
  const base = `${folder}/${safeFileName(title, fallback)}`;
  let path = `${base}.md`;
  for (let i = 2; taken.has(path.toLowerCase()); i++) path = `${base} ${i}.md`;
  return path;
}
