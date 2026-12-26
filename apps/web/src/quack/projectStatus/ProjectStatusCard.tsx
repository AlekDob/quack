import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { NoteSummary } from "@t3tools/contracts/quack/notes";
import {
  isProjectStatusNote,
  projectStatusTemplate,
  readProjectStatus,
  type ProjectHealth,
} from "@t3tools/shared/projectStatus";
import { useNavigate } from "@tanstack/react-router";
import { T, useGT, useMessages } from "gt-react";
import { ActivityIcon, ArrowUpRightIcon, CircleIcon } from "lucide-react";

import { Button } from "~/components/ui/button";
import { Skeleton } from "~/components/ui/skeleton";
import { cn } from "~/lib/utils";
import { useEnvironmentQuery } from "~/state/query";
import { formatRelativeTimeLabel } from "@t3tools/client-runtime/relative-time";
import { useNote, useNotesActions, useNotesList } from "../notes/notesData";
import { quackEnvironment, useQuackEnvironmentId } from "../state";
import { ProjectTaskRing } from "./ProjectTaskRing";

const HEALTH_TONE: Record<ProjectHealth, string> = {
  "in linea": "bg-success/10 text-success ring-success/20",
  "a rischio": "bg-warning/10 text-warning ring-warning/25",
  "in ritardo": "bg-destructive/10 text-destructive ring-destructive/20",
};
const NEXT_STEPS = 3;
const SHELL =
  "w-full max-w-2xl overflow-hidden rounded-2xl border border-border/60 bg-card text-left shadow-xl shadow-black/5 transition-shadow duration-300 hover:shadow-black/10";
const INNER = "rounded-xl border border-border/50 bg-linear-to-br from-muted/50 to-muted/10";

/** Linear-style project status on a new project chat, read from the project's Brain note. */
export function ProjectStatusCard(props: {
  readonly projectId: string;
  readonly projectTitle: string;
}) {
  const environmentId = useQuackEnvironmentId();
  const { notes } = useNotesList(environmentId);
  if (environmentId === null) return null;
  if (notes === null) return <ProjectStatusSkeleton />;
  const summary = notes.find((note) => isProjectStatusNote(note, props.projectId));
  return summary === undefined ? (
    <ProjectStatusEmpty environmentId={environmentId} {...props} />
  ) : (
    <ProjectStatusBody environmentId={environmentId} projectId={props.projectId} note={summary} />
  );
}

function ProjectStatusBody(props: {
  readonly environmentId: EnvironmentId;
  readonly projectId: string;
  readonly note: NoteSummary;
}) {
  const gt = useGT();
  const messages = useMessages();
  const navigate = useNavigate();
  const { note } = useNote(props.environmentId, props.note.path);
  const tasks = useProjectTasks(props.environmentId, props.projectId);
  if (note === undefined) return <ProjectStatusSkeleton />;
  const status = readProjectStatus(note?.body ?? "");
  const steps = status.nextSteps.slice(0, NEXT_STEPS);
  return (
    // Short windows keep only health and summary, so the card never runs past the screen.
    <section
      aria-label={gt`Project status`}
      className={cn(SHELL, "[@media(max-height:48rem)]:pb-4")}
    >
      <header className="flex items-center gap-2.5 px-5 pt-4">
        <HealthPill health={status.health} />
        <span className="text-muted-foreground text-xs">
          {formatRelativeTimeLabel(props.note.updatedAt, messages)}
        </span>
        <Button
          size="xs"
          variant="ghost-muted"
          className="ms-auto"
          onClick={() => void navigate({ to: "/notes", search: { path: props.note.path } })}
        >
          <T>Open in Brain</T>
          <ArrowUpRightIcon aria-hidden />
        </Button>
      </header>
      {status.summary === "" ? null : (
        <p className="line-clamp-3 text-pretty px-5 pt-3 text-foreground/85 text-sm leading-relaxed">
          {status.summary}
        </p>
      )}
      {steps.length === 0 && tasks.total === 0 ? (
        <div className="h-4" />
      ) : (
        <div
          className={cn(
            INNER,
            "m-2 mt-4 flex items-center gap-4 p-3.5 [@media(max-height:48rem)]:hidden",
          )}
        >
          <NextSteps steps={steps} />
          {tasks.total === 0 ? null : <ProjectTaskRing done={tasks.done} total={tasks.total} />}
        </div>
      )}
    </section>
  );
}

function HealthPill(props: { readonly health: ProjectHealth | null }) {
  const gt = useGT();
  const label = props.health === null ? gt`No status yet` : healthLabels(gt)[props.health];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-medium text-xs ring-1 ring-inset",
        props.health ? HEALTH_TONE[props.health] : "bg-muted text-muted-foreground ring-border/60",
      )}
    >
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {label}
    </span>
  );
}

function NextSteps(props: { readonly steps: ReadonlyArray<string> }) {
  if (props.steps.length === 0) return <div className="flex-1" />;
  return (
    <div className="min-w-0 flex-1">
      <p className="text-muted-foreground text-xs uppercase tracking-wide">
        <T>Next steps</T>
      </p>
      <ul className="mt-2 space-y-1.5">
        {props.steps.map((step) => (
          <li key={step} className="flex items-center gap-2 text-foreground/85 text-sm">
            <CircleIcon aria-hidden className="size-3 shrink-0 text-muted-foreground/60" />
            <span className="truncate">{step}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ProjectStatusEmpty(props: {
  readonly environmentId: EnvironmentId;
  readonly projectId: string;
  readonly projectTitle: string;
}) {
  const navigate = useNavigate();
  const { create } = useNotesActions(props.environmentId);
  const createStatus = async () => {
    const path = `Progetti/${props.projectTitle.replace(/[\\/]/g, "-")}.md`;
    const today = new Date().toLocaleDateString("sv-SE");
    const note = await create(path, projectStatusTemplate(props.projectId, today));
    if (note !== null) void navigate({ to: "/notes", search: { path: note.path } });
  };
  return (
    <section className={cn(SHELL, "flex items-center gap-4 p-4")}>
      <div className={cn(INNER, "flex size-10 shrink-0 items-center justify-center")}>
        <ActivityIcon aria-hidden className="size-4 text-muted-foreground" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-medium text-foreground text-sm">
          <T>Project status</T>
        </p>
        <p className="text-muted-foreground text-xs">
          <T>Create it once, then it updates itself after your turns.</T>
        </p>
      </div>
      <Button size="xs" variant="outline" onClick={() => void createStatus()}>
        <T>Create status</T>
      </Button>
    </section>
  );
}

function ProjectStatusSkeleton() {
  const gt = useGT();
  return (
    <div role="status" aria-label={gt`Loading project status`} className={cn(SHELL, "p-5")}>
      <Skeleton shape="pill" className="h-5 w-24" />
      <Skeleton className="mt-3 h-4 w-full" />
      <Skeleton className="mt-1.5 h-4 w-2/3" />
      <Skeleton shape="card" className="mt-4 h-20 w-full" />
    </div>
  );
}

const healthLabels = (gt: ReturnType<typeof useGT>): Record<ProjectHealth, string> => ({
  "in linea": gt`On track`,
  "a rischio": gt`At risk`,
  "in ritardo": gt`Off track`,
});

function useProjectTasks(environmentId: EnvironmentId, projectId: string) {
  const query = useEnvironmentQuery(
    quackEnvironment.tasks({ environmentId, input: { archived: false } }),
    useMessages(),
  );
  const tasks = (query.data?.tasks ?? []).filter(
    (task) => task.projectId === projectId && task.kind === "task",
  );
  return { done: tasks.filter((task) => task.status === "Done").length, total: tasks.length };
}
