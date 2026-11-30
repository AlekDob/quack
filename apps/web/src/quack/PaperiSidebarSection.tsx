import type { Papero } from "@t3tools/contracts";
import { useNavigate } from "@tanstack/react-router";
import { T, useGT } from "gt-react";
import { CalendarDaysIcon, ListChecksIcon, UsersIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Skeleton } from "~/components/ui/skeleton";
import {
  SidebarGroup,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebarMobile,
} from "~/components/ui/sidebar";
import { DuckImage, paperoDuckId } from "./PaperoDuck";
import { usePaperi, useQuackEnvironmentId } from "./state";

type Go = (to: () => void) => void;

/** Quack: the Paperi (each opens its permanent chat), then the Task and Calendario pages. */
export function PaperiSidebarSection() {
  const gt = useGT();
  const navigate = useNavigate();
  const environmentId = useQuackEnvironmentId();
  const { paperi } = usePaperi(environmentId);
  const { isMobile, setOpenMobile } = useSidebarMobile();
  const go: Go = (to) => {
    if (isMobile) setOpenMobile(false);
    to();
  };
  return (
    <SidebarGroup>
      <div className="px-2 pb-1 text-muted-foreground text-xs font-medium">
        <T>Paperi</T>
      </div>
      <SidebarMenu>
        {paperi === null ? (
          <PaperiRowsSkeleton label={gt("Loading your Paperi")} />
        ) : (
          paperi.map((papero) => (
            <PaperoRow key={papero.id} papero={papero} environmentId={environmentId} go={go} />
          ))
        )}
        <QuackLink icon={<UsersIcon />} onClick={() => go(() => void navigate({ to: "/paperi" }))}>
          <T>Manage Paperi</T>
        </QuackLink>
        <QuackLink
          icon={<ListChecksIcon />}
          onClick={() => go(() => void navigate({ to: "/tasks" }))}
        >
          <T context="Quack: the person's to-do list">Tasks</T>
        </QuackLink>
        <QuackLink
          icon={<CalendarDaysIcon />}
          onClick={() => go(() => void navigate({ to: "/calendar" }))}
        >
          <T>Calendar</T>
        </QuackLink>
      </SidebarMenu>
    </SidebarGroup>
  );
}

function PaperoRow({
  papero,
  environmentId,
  go,
}: {
  papero: Papero;
  environmentId: string | null;
  go: Go;
}) {
  const navigate = useNavigate();
  const open = () => {
    if (environmentId === null) return;
    go(
      () =>
        void navigate({
          to: "/$environmentId/$threadId",
          params: { environmentId, threadId: papero.threadId },
        }),
    );
  };
  return (
    <QuackLink icon={<DuckImage duck={paperoDuckId(papero)} className="size-5" />} onClick={open}>
      {papero.name}
    </QuackLink>
  );
}

function QuackLink({
  icon,
  onClick,
  children,
}: {
  icon: ReactNode;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton onClick={onClick}>
        {icon}
        <span className="truncate">{children}</span>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}

function PaperiRowsSkeleton({ label }: { label: string }) {
  return (
    <li role="status" aria-label={label} className="flex flex-col gap-1 px-2 py-1">
      <Skeleton className="h-7 w-full" />
      <Skeleton className="h-7 w-full" />
    </li>
  );
}
