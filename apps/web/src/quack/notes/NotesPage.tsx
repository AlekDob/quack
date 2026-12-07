/* oxlint-disable shadcn/no-unknown-classes -- Alek Notes look lives in notes*.css: outliner surfaces, rendered markdown and pseudo-element dots Tailwind cannot express. */
// /notes: Alek Notes inside Quack. The journal, a note, search and the graph share one scrolling
// sheet; the same page runs in the iPhone app's WebView with ?embed=1 (no app sidebar). Task and
// Calendar are the planner, shown here because tasks are notes.
import { getRouteApi } from "@tanstack/react-router";
import { useGT } from "gt-react";
import {
  CalendarDaysIcon,
  CalendarRangeIcon,
  ListChecksIcon,
  SearchIcon,
  WaypointsIcon,
} from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

import { SidebarInset } from "~/components/ui/sidebar";
import { WorkspacePageHeader } from "~/components/WorkspacePageHeader";
import { isElectron } from "~/env";
import { PlannerView } from "../planner/ui/PlannerView";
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
import { useTypeColors } from "./typeColors";
import { useNotesArrival } from "./useNotesArrival";
import { plainClick, useZoomNav } from "./zoom";
import "./notes.css";
import "./notes-nodes.css";
import "./notes-spatial.css";

const route = getRouteApi("/_chat/notes");

export function NotesPage() {
  const search = route.useSearch();
  const embed = search.embed === true;
  const view = notesViewOf(search);
  if (view === "tasks" || view === "calendar")
    return (
      <SidebarInset className="h-dvh min-h-0 overflow-hidden overscroll-y-none">
        <PlannerShell view={view} />
      </SidebarInset>
    );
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
  const typeColors = useTypeColors(environmentId, notes);
  return (
    <div ref={scroller} className="quack-notes" style={typeColors}>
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

/** Task and Calendar: the planner under a title bar row that holds Brain's dock. */
function PlannerShell({ view }: { readonly view: "tasks" | "calendar" }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col bg-background">
      <WorkspacePageHeader electron={isElectron} className="justify-end border-b border-border">
        <div className="quack-notes planner-nav">
          <NotesNav view={view} embed={false} />
        </div>
      </WorkspacePageHeader>
      <PlannerView weekOnly={view === "calendar"} />
    </div>
  );
}

type NavItem = readonly [NotesView, NotesSearch, string, ReactNode];

/** Journal, Task, Calendar, Search, Graph: a row on a wide sheet, a floating dock on a phone. */
function NotesNav({ view, embed }: { readonly view: NotesView; readonly embed: boolean }) {
  const gt = useGT();
  const zoom = useZoomNav();
  const flag = embed ? { embed: true as const } : {};
  // The iPhone app shows its own Tasks and Calendar next to the WebView.
  const planner: ReadonlyArray<NavItem> = embed
    ? []
    : [
        [
          "tasks",
          { view: "tasks" },
          gt({ context: "Brain view: the to-do list" })`Tasks`,
          <ListChecksIcon key="t" />,
        ],
        [
          "calendar",
          { view: "calendar" },
          gt({ context: "Brain view: the week calendar of the tasks" })`Calendar`,
          <CalendarRangeIcon key="c" />,
        ],
      ];
  const items: ReadonlyArray<NavItem> = [
    ["journals", flag, gt`Journal`, <CalendarDaysIcon key="j" />],
    ...planner,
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
