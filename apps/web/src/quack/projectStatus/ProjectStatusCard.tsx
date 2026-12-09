import type { EnvironmentId, NoteSummary } from "@t3tools/contracts";
import {
  isProjectStatusNote,
  projectStatusTemplate,
  readProjectStatus,
  type ProjectHealth,
} from "@t3tools/shared/projectStatus";
import { useNavigate } from "@tanstack/react-router";
import { T, useGT, useMessages } from "gt-react";

import { InlineButton } from "~/components/ui/button";
import { Skeleton } from "~/components/ui/skeleton";
import { cn } from "~/lib/utils";
import { useEnvironmentQuery } from "~/state/query";
import { formatRelativeTimeLabel } from "~/timestampFormat";
import { useNote, useNotesActions, useNotesList } from "../notes/notesData";
import { quackEnvironment, useQuackEnvironmentId } from "../state";

const HEALTH_DOT: Record<ProjectHealth, string> = {
  "in linea": "bg-success",
  "a rischio": "bg-warning",
  "in ritardo": "bg-destructive",
};
const NEXT_STEPS = 3;
const CARD = "w-full max-w-xl rounded-lg border border-border/60 bg-card/40 px-4 py-3 text-left";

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
  const healthLabel = status.health === null ? null : healthLabels(gt)[status.health];
  return (
    <section aria-label={gt`Project status`} className={CARD}>
      <div className="flex items-center gap-2 text-sm">
        <span
          aria-hidden
          className={cn(
            "size-2 shrink-0 rounded-full",
            status.health ? HEALTH_DOT[status.health] : "bg-muted-foreground/40",
          )}
        />
        <span className="font-medium text-foreground">{healthLabel ?? gt`No status yet`}</span>
        <span className="text-muted-foreground text-xs">
          {formatRelativeTimeLabel(props.note.updatedAt, undefined, messages)}
        </span>
        <InlineButton
          tone="muted"
          className="ms-auto"
          onClick={() => void navigate({ to: "/notes", search: { path: props.note.path } })}
        >
          <T>Open in Brain</T>
        </InlineButton>
      </div>
      {status.summary === "" ? null : (
        <p className="mt-1.5 line-clamp-3 text-muted-foreground text-sm">{status.summary}</p>
      )}
      {status.nextSteps.length === 0 ? null : (
        <ul className="mt-1.5 space-y-0.5 text-muted-foreground text-xs">
          {status.nextSteps.slice(0, NEXT_STEPS).map((step) => (
            <li key={step} className="truncate">
              {`· ${step}`}
            </li>
          ))}
        </ul>
      )}
      <ProjectTaskProgress tasks={tasks} />
    </section>
  );
}

function ProjectTaskProgress(props: { readonly tasks: ProjectTasks }) {
  const gt = useGT();
  const { done, total } = props.tasks;
  if (total === 0) return null;
  return (
    <div className="mt-2.5 flex items-center gap-2 text-muted-foreground text-xs">
      <div className="h-1 flex-1 overflow-hidden rounded-full bg-muted-foreground/15">
        <div className="h-full bg-success" style={{ width: `${(done / total) * 100}%` }} />
      </div>
      <span>{gt`${{ done }} of ${{ total }} tasks`}</span>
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
    <section className={cn(CARD, "flex items-center gap-3 text-sm text-muted-foreground")}>
      <span className="min-w-0 flex-1">
        <T>No project status yet. Once created, it updates itself after your turns.</T>
      </span>
      <InlineButton tone="muted" onClick={() => void createStatus()}>
        <T>Create status</T>
      </InlineButton>
    </section>
  );
}

function ProjectStatusSkeleton() {
  const gt = useGT();
  return (
    <div role="status" aria-label={gt`Loading project status`} className={CARD}>
      <Skeleton className="h-5 w-40" />
      <Skeleton className="mt-2 h-4 w-full" />
      <Skeleton className="mt-1 h-4 w-2/3" />
    </div>
  );
}

const healthLabels = (gt: ReturnType<typeof useGT>): Record<ProjectHealth, string> => ({
  "in linea": gt`On track`,
  "a rischio": gt`At risk`,
  "in ritardo": gt`Off track`,
});

type ProjectTasks = ReturnType<typeof useProjectTasks>;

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
