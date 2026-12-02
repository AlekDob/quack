// Adapted from Up.computer (MIT), apps/web/src/extensionApi.ts (WorkspacePageHeader's clearCollapsedSidebar)
import type { ReactNode } from "react";

import { WorkspacePageHeader } from "~/components/WorkspacePageHeader";
import { isElectron } from "~/env";
import { cn } from "~/lib/utils";

/**
 * A planner header in the title bar row. Only the row's first header clears
 * the collapsed sidebar's toggle; our `WorkspacePageHeader` always does, so
 * the others pin their start gutter back.
 */
export function PlannerHeader(props: {
  /** In the window's title bar (drags the Electron window); off for the list stacked under the week. */
  readonly titleBar: boolean;
  readonly clearCollapsedSidebar: boolean;
  readonly reserveNativeControls: boolean;
  readonly className?: string;
  readonly children: ReactNode;
}) {
  return (
    <WorkspacePageHeader
      electron={isElectron && props.titleBar}
      reserveNativeControls={isElectron && props.titleBar && props.reserveNativeControls}
      className={cn(
        "border-b border-border",
        !props.clearCollapsedSidebar && "pl-(--workspace-gutter-start)!",
        props.className,
      )}
    >
      {props.children}
    </WorkspacePageHeader>
  );
}
