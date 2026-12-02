/* oxlint-disable shadcn/no-unknown-classes -- Alek Notes look lives in notes*.css: outliner surfaces, rendered markdown and pseudo-element dots Tailwind cannot express. */
// /notes: Alek Notes inside Quack. The journal, a note, search and the graph share one scrolling
// sheet; the same page runs in the iPhone app's WebView with ?embed=1 (no app sidebar).
import { getRouteApi } from "@tanstack/react-router";
import { useGT } from "gt-react";
import { CalendarDaysIcon, SearchIcon, WaypointsIcon } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

import { SidebarInset } from "~/components/ui/sidebar";
import { QuackServerNotice } from "../QuackServerNotice";
import { useQuackEnvironmentId, useUnreachableQuackServer } from "../state";
import { GraphView } from "./GraphView";
import { JournalsView } from "./JournalsView";
import { notesViewOf, type NotesSearch, type NotesView } from "./lib/notesSearch";
import { notesHref } from "./Markdown";
import { useNotesActions, useNotesList } from "./notesData";
import { NotesContext } from "./notesContext";
import { NoteView } from "./NoteView";
import { SearchView } from "./SearchView";
import { NoteListSkeleton } from "./Skeletons";
import { useNotesArrival } from "./useNotesArrival";
import { plainClick, useZoomNav } from "./zoom";
import "./notes.css";
import "./notes-nodes.css";
import "./notes-spatial.css";

const route = getRouteApi("/_chat/notes");

export function NotesPage() {
  const search = route.useSearch();
  const embed = search.embed === true;
  const content = <NotesShell search={search} />;
  if (embed) return <div className="h-dvh min-h-0 bg-background">{content}</div>;
  return <SidebarInset className="h-dvh min-h-0 overflow-hidden">{content}</SidebarInset>;
}

function NotesShell({ search }: { readonly search: NotesSearch }) {
  const gt = useGT();
  const environmentId = useQuackEnvironmentId();
  const { notes, error } = useNotesList(environmentId);
  const unreachable = useUnreachableQuackServer();
  const scroller = useRef<HTMLDivElement>(null);
  useNotesArrival(scroller);
  useKeyboardInset();
  return (
    <div ref={scroller} className="quack-notes">
      <main className="main">
        {error ? (
          <p className="status" role="alert">
            {error}
          </p>
        ) : unreachable && notes === null ? (
          <QuackServerNotice server={unreachable} />
        ) : environmentId === null || notes === null ? (
          <NoteListSkeleton label={gt`Loading your notes`} />
        ) : (
          <ShellWithData environmentId={environmentId} notes={notes} search={search} />
        )}
      </main>
      <NotesNav view={notesViewOf(search)} embed={search.embed === true} />
    </div>
  );
}

function ShellWithData(props: {
  readonly environmentId: Parameters<typeof useNotesActions>[0];
  readonly notes: NonNullable<ReturnType<typeof useNotesList>["notes"]>;
  readonly search: NotesSearch;
}) {
  const actions = useNotesActions(props.environmentId);
  const { search } = props;
  const value = {
    environmentId: props.environmentId,
    notes: props.notes,
    actions,
    embed: search.embed === true,
  };
  const view = notesViewOf(search);
  return (
    <NotesContext.Provider value={value}>
      {view === "note" ? (
        <NoteView
          key={search.path ?? search.create}
          {...(search.path ? { path: search.path } : {})}
          {...(search.create ? { create: search.create } : {})}
          {...(search.b ? { b: search.b } : {})}
        />
      ) : view === "search" ? (
        <SearchView search={search} />
      ) : view === "graph" ? (
        <GraphView />
      ) : (
        <JournalsView />
      )}
    </NotesContext.Provider>
  );
}

/** Journal, Search, Graph: a row on a wide sheet, a floating dock on a phone (notes.css). */
function NotesNav({ view, embed }: { readonly view: NotesView; readonly embed: boolean }) {
  const gt = useGT();
  const zoom = useZoomNav();
  const flag = embed ? { embed: true as const } : {};
  const items: ReadonlyArray<readonly [NotesView, NotesSearch, string, ReactNode]> = [
    ["journals", flag, gt`Journal`, <CalendarDaysIcon key="j" />],
    ["search", { view: "search", ...flag }, gt`Search`, <SearchIcon key="s" />],
    ["graph", { view: "graph", ...flag }, gt`Graph`, <WaypointsIcon key="g" />],
  ];
  return (
    <nav className="dock" aria-label={gt`Notes navigation`}>
      {items.map(([id, search, label, icon]) => (
        <a
          key={id}
          href={notesHref(search)}
          className={`dock-item${view === id ? " active" : ""}`}
          aria-current={view === id ? "page" : undefined}
          onClick={(e) => {
            if (!plainClick(e)) return;
            e.preventDefault();
            zoom(search, { dir: "out" });
          }}
        >
          {icon}
          <span className="dock-label">{label}</span>
        </a>
      ))}
    </nav>
  );
}

/** iOS keeps fixed bars behind the keyboard: its height becomes --kb-inset for the block toolbar. */
function useKeyboardInset() {
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- follows the visual viewport while the keyboard opens and closes
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => {
      const inset = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      document.documentElement.style.setProperty("--kb-inset", `${Math.round(inset)}px`);
    };
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    update();
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, []);
}
