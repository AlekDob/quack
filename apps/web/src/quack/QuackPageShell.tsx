import type { ReactNode } from "react";

import { WorkspaceBreadcrumb, WorkspaceBreadcrumbItem } from "~/components/WorkspaceBreadcrumb";
import { WorkspacePageHeader } from "~/components/WorkspacePageHeader";
import { Skeleton } from "~/components/ui/skeleton";
import { SidebarInset } from "~/components/ui/sidebar";
import { isElectron } from "~/env";

/** The frame of the Paperi, Task and Calendario pages: titlebar header and a scrolling body. */
export function QuackPageShell({
  title,
  actions,
  children,
}: {
  title: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <SidebarInset className="h-dvh min-h-0 overflow-hidden overscroll-y-none">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-background">
        <WorkspacePageHeader electron={isElectron} className="relative bg-background">
          <WorkspaceBreadcrumb ariaLabel={title}>
            <WorkspaceBreadcrumbItem current>
              <h1 className="truncate">{title}</h1>
            </WorkspaceBreadcrumbItem>
          </WorkspaceBreadcrumb>
          <div className="min-w-0 flex-1" />
          <div className="flex items-center gap-1 [-webkit-app-region:no-drag]">{actions}</div>
        </WorkspacePageHeader>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      </div>
    </SidebarInset>
  );
}

/** Rows the size of the real list while it loads. */
export function QuackRowsSkeleton({ rows = 4, label }: { rows?: number; label: string }) {
  return (
    <div role="status" aria-label={label} className="flex flex-col gap-2">
      {Array.from({ length: rows }, (_, index) => (
        <Skeleton key={index} className="h-10 w-full" />
      ))}
    </div>
  );
}
