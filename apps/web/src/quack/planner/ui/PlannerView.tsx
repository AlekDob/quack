// Adapted from Up.computer (MIT), packages/tasks-web/src/planner/ui/PlannerView.tsx
import { availableScratchWorkspaceRoot } from "@t3tools/client-runtime/operations/projects";
import { isScratchProject } from "@t3tools/client-runtime/state/projects";
import type { EnvironmentId } from "@t3tools/contracts";
import { useGT } from "gt-react";
import { useLayoutEffect, useState } from "react";

import { Skeleton } from "~/components/ui/skeleton";
import { SidebarInset } from "~/components/ui/sidebar";
import { observeResize } from "~/lib/observeResize";
import { useEnvironments } from "~/state/environments";
import { useProjects } from "~/state/entities";
import { QuackServerNotice } from "../../QuackServerNotice.tsx";
import { useQuackEnvironmentId, useUnreachableQuackServer } from "../../state.ts";
import { useStoredPlannerKind } from "../data/preferences.ts";
import { plannerIsWide } from "@t3tools/shared/planner/plannerWidth";
import { PlannerBody } from "./PlannerBody.tsx";
import type { PlannerProject } from "./ProjectChip.tsx";

/** The environment's projects a task can be in: not archived, not the scratch chats' folder. */
function usePlannerProjects(environmentId: EnvironmentId | null): readonly PlannerProject[] {
  const projects = useProjects();
  const { environments } = useEnvironments();
  const environment = environments.find((entry) => entry.environmentId === environmentId);
  const scratchRoot = availableScratchWorkspaceRoot(
    environment?.connection.phase,
    environment?.serverConfig,
  );
  return projects
    .filter(
      (project) =>
        project.environmentId === environmentId &&
        !project.archivedAt &&
        !isScratchProject(project, scratchRoot),
    )
    .map((project) => ({ id: project.id, name: project.title, favicon: project }));
}

/** The planner's frame while the environment is not known yet: the title bar row and a blank week. */
function PlannerSkeleton() {
  const gt = useGT();
  return (
    <div role="status" aria-label={gt`Loading the planner`} className="absolute inset-0 p-4">
      <Skeleton className="h-8 w-48" />
      <div className="mt-6 flex flex-col gap-3">
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-14 w-full" />
      </div>
    </div>
  );
}

/**
 * /tasks: the person's tasks and routines with the week beside them, or on
 * top on a narrow window. It has no page header: the list and week headers
 * are the title bar row.
 */
export function PlannerView() {
  const environmentId = useQuackEnvironmentId();
  const unreachable = useUnreachableQuackServer();
  const projects = usePlannerProjects(environmentId);
  const [kind, setKind] = useStoredPlannerKind();
  // The layout follows the planner's own width. The observer's first call lands
  // before paint, and the body waits for it so the wrong layout never shows.
  const [plannerElement, setPlannerElement] = useState<HTMLDivElement | null>(null);
  const [plannerWidth, setPlannerWidth] = useState<number | null>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- a resize observer on the planner element's DOM size
  useLayoutEffect(() => {
    if (!plannerElement) return;
    return observeResize(plannerElement, (entries) => {
      const entry = entries.at(-1);
      if (entry) setPlannerWidth(entry.contentRect.width);
    });
  }, [plannerElement]);
  return (
    <SidebarInset className="h-dvh min-h-0 overflow-hidden overscroll-y-none">
      <div ref={setPlannerElement} className="relative min-h-0 flex-1 bg-background">
        {unreachable ? (
          <QuackServerNotice server={unreachable} />
        ) : environmentId === null ? (
          <PlannerSkeleton />
        ) : plannerWidth === null ? null : (
          <PlannerBody
            key={environmentId}
            environmentId={environmentId}
            wide={plannerIsWide(plannerWidth)}
            plannerRoot={plannerElement}
            projects={projects}
            kind={kind}
            onKindChange={setKind}
          />
        )}
      </div>
    </SidebarInset>
  );
}
