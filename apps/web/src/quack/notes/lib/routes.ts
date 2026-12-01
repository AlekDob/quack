// Where Notes pages live: one route, /notes, and the page in search params (like /paperi), so a
// note path or a block address never has to fit a URL segment.

export type NotesView = "search" | "graph" | "note" | "folder" | "new" | "tasks" | "calendar";

export interface NotesSearch {
  readonly view?: NotesView;
  /** Note path (view "note"). */
  readonly path?: string;
  /** Zoomed block address, e.g. "0.2" (view "note"). */
  readonly b?: string;
  /** Search query (view "search"). */
  readonly q?: string;
  /** Folder (view "folder"); "" is the vault root. */
  readonly dir?: string;
  /** Title of a note a [[link]] points to but that does not exist yet (view "new"). */
  readonly title?: string;
  /** Papero id whose memory the search lists. */
  readonly papero?: string;
}

const VIEWS: ReadonlySet<string> = new Set([
  "search",
  "graph",
  "note",
  "folder",
  "new",
  "tasks",
  "calendar",
]);

// The router parses JSON-looking values ("0.1" → 0.1); every param here is text.
const text = (value: unknown, max: number) =>
  typeof value === "string" || typeof value === "number" ? String(value).slice(0, max) : undefined;

export function validateNotesSearch(raw: Record<string, unknown>): NotesSearch {
  const view = typeof raw.view === "string" && VIEWS.has(raw.view) ? raw.view : undefined;
  const entries = {
    view,
    path: text(raw.path, 300),
    b: text(raw.b, 100),
    q: text(raw.q, 500),
    dir: text(raw.dir, 300),
    title: text(raw.title, 200),
    papero: text(raw.papero, 200),
  };
  return Object.fromEntries(
    Object.entries(entries).filter(([, value]) => value !== undefined),
  ) as NotesSearch;
}

export const noteTarget = (path: string, block?: string): NotesSearch =>
  block ? { view: "note", path, b: block } : { view: "note", path };
export const folderTarget = (dir: string): NotesSearch => ({ view: "folder", dir });
export const searchTarget = (q: string): NotesSearch =>
  q ? { view: "search", q } : { view: "search" };
export const newNoteTarget = (title: string): NotesSearch => ({ view: "new", title });
export const TODAY_TARGET: NotesSearch = {};

/** Same page and same params: crumbs and React keys compare targets by this. */
export const targetKey = (target: NotesSearch) => JSON.stringify(target);
