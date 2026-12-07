// Where Notes is: one route, /notes, with the view in the search params, so a link, Back and the
// iPhone's WebView (?embed=1, no sidebar) all land on the same place.
export type NotesView = "journals" | "search" | "graph" | "note" | "tasks" | "calendar";

/** Views in the search params; Task and Calendar are the planner (tasks are notes). */
const SEARCH_VIEWS = ["search", "graph", "tasks", "calendar"] as const;
type SearchView = (typeof SEARCH_VIEWS)[number];
const isSearchView = (value: unknown): value is SearchView =>
  SEARCH_VIEWS.some((view) => view === value);

export interface NotesSearch {
  /** A note's path; with `b`, the address of the zoomed block. */
  readonly path?: string;
  readonly b?: string;
  /** A [[link]] to a note that does not exist yet: the title to create. */
  readonly create?: string;
  readonly view?: SearchView;
  readonly q?: string;
  /** Shown inside the mobile app's WebView: no app sidebar or chrome. */
  readonly embed?: true;
}

const text = (value: unknown, max: number) =>
  typeof value === "string" && value ? value.slice(0, max) : undefined;

/** The router parses "?embed=1" as a number, so every truthy spelling counts. */
const isOn = (value: unknown) => value === true || value === 1 || value === "1" || value === "true";

/** react-native-webview injects this bridge, so the page knows it is in the app even without ?embed=1. */
const isInAppWebView = () => typeof window !== "undefined" && "ReactNativeWebView" in window;

const isEmbed = (value: unknown) => isOn(value) || isInAppWebView();

export function validateNotesSearch(raw: Record<string, unknown>): NotesSearch {
  const path = text(raw.path, 300);
  const b = text(raw.b, 60);
  const create = text(raw.create, 200);
  const q = text(raw.q, 200);
  const view = isSearchView(raw.view) ? raw.view : undefined;
  return {
    ...(path ? { path } : {}),
    ...(b ? { b } : {}),
    ...(create ? { create } : {}),
    ...(view ? { view } : {}),
    ...(q ? { q } : {}),
    ...(isEmbed(raw.embed) ? { embed: true as const } : {}),
  };
}

export function notesViewOf(search: NotesSearch): NotesView {
  if (search.path || search.create) return "note";
  // The iPhone app has its own Tasks and Calendar: its WebView stays on the notes.
  if (search.embed && (search.view === "tasks" || search.view === "calendar")) return "journals";
  return search.view ?? "journals";
}

/** Search params of a note (or one of its blocks), keeping the embed flag. */
export const noteSearch = (
  path: string,
  block: string | undefined,
  embed: boolean,
): NotesSearch => ({
  path,
  ...(block ? { b: block } : {}),
  ...(embed ? { embed: true as const } : {}),
});

/** True for /notes in the iPhone app: the root layout hides the app sidebar for it. */
export function isNotesEmbed(location: { readonly pathname: string; readonly search: unknown }) {
  const search = location.search as Record<string, unknown> | null;
  return location.pathname === "/notes" && isEmbed(search?.embed);
}
