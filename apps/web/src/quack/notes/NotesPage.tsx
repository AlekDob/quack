// Quack: /notes, Alek Notes inside Quack. The header switches Today / Tasks / Calendar / Search /
// Graph; Tasks and Calendar are the planner (tasks are notes), the rest Alek Notes' sheet, scoped
// by `.notes-root` (notes.css).
import type { EnvironmentId } from "@t3tools/contracts";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useGT } from "gt-react";
import {
  BookOpenIcon,
  CalendarDaysIcon,
  ListChecksIcon,
  NetworkIcon,
  SearchIcon,
} from "lucide-react";
import { useState, type CSSProperties, type ReactNode } from "react";

import { Skeleton } from "~/components/ui/skeleton";
import { SidebarInset } from "~/components/ui/sidebar";
import { ToggleGroup, ToggleGroupItem } from "~/components/ui/toggle-group";
import { WorkspaceBreadcrumb, WorkspaceBreadcrumbItem } from "~/components/WorkspaceBreadcrumb";
import { WorkspacePageHeader } from "~/components/WorkspacePageHeader";
import { isElectron } from "~/env";
import { isQuackServerOff, LocalServerOff } from "../LocalServerOff";
import { PlannerView } from "../planner/ui/PlannerView.tsx";
import { usePaperi, useQuackEnvironmentId } from "../state";
import { useNoteActions, useNoteSource, useVaultIndex } from "./data/notesData.ts";
import type { NotesSearch } from "./lib/routes.ts";
import { readTypeColors, typeColorVars, TYPES_PATH, withTypeColor } from "./lib/typeColors.ts";
import { FolderPage } from "./pages/FolderPage.tsx";
import { GraphPage } from "./pages/GraphPage.tsx";
import { JournalsPage } from "./pages/JournalsPage.tsx";
import { NewNotePage } from "./pages/NewNotePage.tsx";
import { NotePage } from "./pages/NotePage.tsx";
import { PaperoMemoryPage } from "./pages/PaperoMemoryPage.tsx";
import { SearchPage } from "./pages/SearchPage.tsx";
import { NotesContext, type NotesContextValue } from "./ui/NotesContext.ts";
import "./notes.css";
import "./notes-sheet.css";
import "./notes-nodes.css";

const SECTIONS = ["today", "tasks", "calendar", "search", "graph"] as const;
type Section = (typeof SECTIONS)[number];
const isSection = (value: unknown): value is Section =>
  SECTIONS.some((section) => section === value);

const sectionOf = (search: NotesSearch): Section | null =>
  search.view === undefined ? "today" : isSection(search.view) ? search.view : null;

export function NotesPage() {
  const environmentId = useQuackEnvironmentId();
  const section = sectionOf(useSearch({ from: "/_chat/notes" }));
  return (
    <SidebarInset className="h-dvh min-h-0 overflow-hidden overscroll-y-none">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-background">
        <NotesHeader />
        {section === "tasks" || section === "calendar" ? (
          <PlannerView weekOnly={section === "calendar"} />
        ) : isQuackServerOff(environmentId) ? (
          <LocalServerOff />
        ) : environmentId === null ? (
          <NotesFrame>
            <PageSkeleton />
          </NotesFrame>
        ) : (
          <NotesVault key={environmentId} environmentId={environmentId} />
        )}
      </div>
    </SidebarInset>
  );
}

function NotesHeader() {
  const gt = useGT();
  const navigate = useNavigate();
  const search = useSearch({ from: "/_chat/notes" });
  const section = sectionOf(search);
  const labels: Record<Section, string> = {
    today: gt("Today", { $context: "Notes: the journal of the day" }),
    tasks: gt("Tasks", { $context: "Notes: the to-do list, tasks are notes" }),
    calendar: gt("Calendar", { $context: "Notes: the week calendar of the tasks" }),
    search: gt("Search", { $context: "Notes: search the notes" }),
    graph: gt("Graph", { $context: "Notes: the notes' link graph" }),
  };
  const go = (next: Section) =>
    void navigate({ to: "/notes", search: next === "today" ? {} : { view: next } });
  return (
    <WorkspacePageHeader
      electron={isElectron}
      data-n="notes-header"
      className="relative border-b border-border bg-background"
    >
      <WorkspaceBreadcrumb ariaLabel={gt("Notes")}>
        <WorkspaceBreadcrumbItem current>
          <h1 className="truncate">{gt("Notes")}</h1>
        </WorkspaceBreadcrumbItem>
      </WorkspaceBreadcrumb>
      <div className="min-w-0 flex-1" />
      <ToggleGroup
        className="[-webkit-app-region:no-drag]"
        aria-label={gt("Notes pages")}
        value={section === null ? [] : [section]}
        onValueChange={(value) => {
          const next = value[0];
          if (isSection(next)) go(next);
        }}
      >
        <ToggleGroupItem value="today" aria-label={labels.today}>
          <BookOpenIcon aria-hidden />
          {labels.today}
        </ToggleGroupItem>
        <ToggleGroupItem value="tasks" aria-label={labels.tasks}>
          <ListChecksIcon aria-hidden />
          {labels.tasks}
        </ToggleGroupItem>
        <ToggleGroupItem value="calendar" aria-label={labels.calendar}>
          <CalendarDaysIcon aria-hidden />
          {labels.calendar}
        </ToggleGroupItem>
        <ToggleGroupItem value="search" aria-label={labels.search}>
          <SearchIcon aria-hidden />
          {labels.search}
        </ToggleGroupItem>
        <ToggleGroupItem value="graph" aria-label={labels.graph}>
          <NetworkIcon aria-hidden />
          {labels.graph}
        </ToggleGroupItem>
      </ToggleGroup>
    </WorkspacePageHeader>
  );
}

/** The scrolling sheet, Alek Notes' `.main`. */
function NotesFrame({
  children,
  onScroller,
  style,
}: {
  readonly children: ReactNode;
  readonly onScroller?: (element: HTMLDivElement | null) => void;
  readonly style?: CSSProperties;
}) {
  return (
    <div
      ref={onScroller}
      data-n="notes-root notes-scroll"
      className="min-h-0 flex-1 overflow-y-auto"
      style={style}
    >
      <main data-n="notes-main">{children}</main>
    </div>
  );
}

function NotesVault({ environmentId }: { readonly environmentId: EnvironmentId }) {
  const gt = useGT();
  const search = useSearch({ from: "/_chat/notes" });
  const { vault, error } = useVaultIndex(environmentId);
  const { paperi } = usePaperi(environmentId);
  const actions = useNoteActions(environmentId);
  const types = useNoteSource(environmentId, TYPES_PATH);
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  const typeColors = readTypeColors(types?.body);
  const setTypeColor: NotesContextValue["setTypeColor"] = (type, color) =>
    void actions.save(TYPES_PATH, withTypeColor(types?.body, type, color));
  if (vault === null)
    return (
      <NotesFrame>
        {error ? (
          <p data-n="status err" role="alert">
            {error}
          </p>
        ) : (
          <PageSkeleton label={gt("Loading the notes")} />
        )}
      </NotesFrame>
    );
  const context = {
    environmentId,
    vault,
    paperi: paperi ?? [],
    actions,
    typeColors,
    setTypeColor,
    scroller,
  };
  return (
    <NotesContext value={context}>
      <NotesFrame
        onScroller={setScroller}
        style={{
          ...typeColorVars(typeColors),
          // An empty block's placeholder is CSS content; the text still follows the language.
          ["--n-empty-text" as string]: JSON.stringify(
            gt("Write…", { $context: "placeholder of an empty note block" }),
          ),
        }}
      >
        <NotesView search={search} />
      </NotesFrame>
    </NotesContext>
  );
}

function NotesView({ search }: { readonly search: NotesSearch }) {
  if (search.view === "note" && search.path)
    return <NotePage path={search.path} block={search.b} />;
  if (search.view === "new" && search.title) return <NewNotePage title={search.title} />;
  if (search.view === "folder") return <FolderPage dir={search.dir ?? ""} />;
  if (search.view === "graph") return <GraphPage />;
  if (search.view === "search" && search.papero)
    return <PaperoMemoryPage paperoId={search.papero} />;
  if (search.view === "search") return <SearchPage q={search.q ?? ""} />;
  return <JournalsPage />;
}

// The final shape (title + rows), never a "Loading…" text.
function PageSkeleton({ label }: { readonly label?: string }) {
  const gt = useGT();
  return (
    <div role="status" aria-label={label ?? gt("Loading the notes")}>
      <Skeleton className="mb-4 h-7 w-40" />
      {Array.from({ length: 8 }, (_, i) => (
        <Skeleton key={i} className="mb-1 h-9.5" />
      ))}
    </div>
  );
}
