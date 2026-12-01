import type { ReactNode } from "react";

import { WorkspacePageHeader } from "~/components/WorkspacePageHeader";
import { cn } from "~/lib/utils";

/**
 * A planner header. The planner lives under the Notes page header, which owns the title bar,
 * so these never drag the window nor clear the collapsed sidebar's toggle.
 */
export function PlannerHeader(props: {
  readonly className?: string;
  readonly children: ReactNode;
}) {
  return (
    <WorkspacePageHeader
      className={cn("border-b border-border pl-(--workspace-gutter-start)!", props.className)}
    >
      {props.children}
    </WorkspacePageHeader>
  );
}
