// Adapted from Up.computer (MIT), packages/tasks-web/src/bots/Bots.tsx (SidebarBots, BotsSection)
import {
  closestCenter,
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { restrictToParentElement, restrictToVerticalAxis } from "@dnd-kit/modifiers";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import type { EnvironmentId, Papero } from "@t3tools/contracts";
import { useLocation, useNavigate, useParams } from "@tanstack/react-router";
import { movePaperoInOrder, orderPaperi } from "@t3tools/shared/paperoOrder";
import * as Schema from "effect/Schema";
import { T, useGT } from "gt-react";
import { BrainIcon, ListChecksIcon, PlusIcon } from "lucide-react";
import { useEffect } from "react";

import { Collapsible, CollapsiblePanel } from "~/components/ui/collapsible";
import {
  SidebarGroup,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebarMobile,
} from "~/components/ui/sidebar";
import { useLocalStorage } from "~/hooks/useLocalStorage";
import { cn } from "~/lib/utils";
import { QuackServerNotice } from "../QuackServerNotice";
import { usePaperi, useQuackEnvironmentId, useUnreachableQuackServer } from "../state";
import { PaperoSidebarRow, SortablePaperoItem } from "./PaperoSidebarRow";
import {
  SIDEBAR_FACE_SLOT,
  SIDEBAR_LIST_ROW,
  SIDEBAR_LIST_ROW_REST,
  SIDEBAR_MENU_SCOPE,
  SIDEBAR_SECTION_HEADER_GAP,
  SidebarEmptyRow,
  SidebarSectionHeader,
  SidebarSectionHeaderAction,
} from "./sidebarParts";

const PAPERI_ORDER_STORAGE_KEY = "quack:paperi-order";
const PAPERI_OPEN_STORAGE_KEY = "quack:paperi-open";
const PAPERI_COUNT_STORAGE_KEY = "quack:paperi-count";
const NO_ORDER: ReadonlyArray<string> = [];
const orderSchema = Schema.Array(Schema.String);
// useSensor memoizes on its options' identity; fresh ones rebuild the DndContext.
const DRAG_SENSOR_OPTIONS = { activationConstraint: { distance: 6 } };
const DRAG_MODIFIERS = [restrictToVerticalAxis, restrictToParentElement];

/** Quack: the Paperi section (each row opens its permanent chat), then the Tasks page. */
export function PaperiSidebar() {
  const gt = useGT();
  const navigate = useNavigate();
  const environmentId = useQuackEnvironmentId();
  const { paperi } = usePaperi(environmentId);
  const unreachable = useUnreachableQuackServer();
  const [open, setOpen] = useLocalStorage(PAPERI_OPEN_STORAGE_KEY, true, Schema.Boolean);
  const [count, setCount] = useLocalStorage(PAPERI_COUNT_STORAGE_KEY, 0, Schema.Number);
  const loadedCount = paperi?.length ?? null;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- remembers the row count in localStorage for the next load's skeleton
  useEffect(() => {
    if (loadedCount !== null) setCount(loadedCount);
  }, [loadedCount, setCount]);
  const { isMobile, setOpenMobile } = useSidebarMobile();
  const closeMobile = () => {
    if (isMobile) setOpenMobile(false);
  };
  const createPapero = () => {
    closeMobile();
    void navigate({ to: "/paperi", search: {} });
  };
  return (
    <SidebarGroup>
      <Collapsible open={open}>
        <SidebarSectionHeader
          title={gt`Agents`}
          open={open}
          onToggle={() => setOpen(!open)}
          action={
            <SidebarSectionHeaderAction label={gt`New agent`} onClick={createPapero}>
              <PlusIcon />
            </SidebarSectionHeaderAction>
          }
        />
        <CollapsiblePanel>
          <div className={cn(SIDEBAR_SECTION_HEADER_GAP, SIDEBAR_MENU_SCOPE)}>
            <SidebarMenu>
              {unreachable && paperi === null ? (
                <QuackServerNotice server={unreachable} compact />
              ) : environmentId === null || paperi === null ? (
                <PaperiSkeleton rows={count} label={gt`Loading your agents`} />
              ) : paperi.length === 0 ? (
                <SidebarEmptyRow label={gt`New agent`} onClick={createPapero} />
              ) : (
                <PaperiRows
                  environmentId={environmentId}
                  paperi={paperi}
                  onNavigate={closeMobile}
                />
              )}
            </SidebarMenu>
          </div>
        </CollapsiblePanel>
      </Collapsible>
      <div className={cn("pt-1", SIDEBAR_MENU_SCOPE)}>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              onClick={() => {
                closeMobile();
                void navigate({ to: "/tasks" });
              }}
            >
              <ListChecksIcon />
              <span className="truncate">
                <T context="Quack: the person's to-do list">Tasks</T>
              </span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton
              onClick={() => {
                closeMobile();
                void navigate({ to: "/notes", search: {} });
              }}
            >
              <BrainIcon />
              <span className="truncate">
                <T context="Quack: the person's notes vault, named Brain">Brain</T>
              </span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </div>
    </SidebarGroup>
  );
}

/** Whether a Papero is the one on screen: its settings page or its chat. */
function useIsPaperoActive() {
  const params = useParams({ strict: false });
  const pageId = useLocation({
    select: (location) => {
      if (location.pathname !== "/paperi") return null;
      const { id } = location.search as Record<string, unknown>;
      return typeof id === "string" ? id : null;
    },
  });
  return (papero: Papero) => pageId === papero.id || params.threadId === papero.threadId;
}

/** The Paperi in the order the person dragged them, kept in this browser. */
function PaperiRows({
  environmentId,
  paperi,
  onNavigate,
}: {
  readonly environmentId: EnvironmentId;
  readonly paperi: ReadonlyArray<Papero>;
  readonly onNavigate: () => void;
}) {
  const navigate = useNavigate();
  const [order, setOrder] = useLocalStorage(PAPERI_ORDER_STORAGE_KEY, NO_ORDER, orderSchema);
  const shown = orderPaperi(paperi, order);
  const sensors = useSensors(useSensor(PointerSensor, DRAG_SENSOR_OPTIONS));
  const isActive = useIsPaperoActive();
  const handleDragEnd = (event: DragEndEvent) => {
    if (event.over === null) return;
    setOrder(
      movePaperoInOrder({
        order,
        paperi,
        activeId: String(event.active.id),
        overId: String(event.over.id),
      }),
    );
  };
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={DRAG_MODIFIERS}
      onDragEnd={handleDragEnd}
    >
      <SortableContext
        items={shown.map((papero) => papero.id)}
        strategy={verticalListSortingStrategy}
      >
        {shown.map((papero) => (
          <SortablePaperoItem key={papero.id} id={papero.id}>
            <PaperoSidebarRow
              environmentId={environmentId}
              papero={papero}
              active={isActive(papero)}
              onOpen={() => {
                onNavigate();
                void navigate({
                  to: "/$environmentId/$threadId",
                  params: { environmentId, threadId: papero.threadId },
                });
              }}
              onSettings={() => {
                onNavigate();
                void navigate({ to: "/paperi", search: { id: papero.id } });
              }}
            />
          </SortablePaperoItem>
        ))}
      </SortableContext>
    </DndContext>
  );
}

/** As many rows as the list last had, so the sections below do not jump when it arrives. */
function PaperiSkeleton({ rows, label }: { readonly rows: number; readonly label: string }) {
  return (
    <li role="status" aria-label={label} className="flex flex-col gap-1">
      {Array.from({ length: Math.max(rows, 1) }, (_, index) => (
        <div key={index} className={cn(SIDEBAR_LIST_ROW, SIDEBAR_LIST_ROW_REST)}>
          <span className={cn(SIDEBAR_FACE_SLOT, "animate-pulse rounded-md bg-muted")} />
          <span className="h-3 w-24 animate-pulse rounded bg-muted" />
        </div>
      ))}
    </li>
  );
}
