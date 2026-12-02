// Adapted from Up.computer (MIT), packages/tasks-web/src/planner/ui/usePlannerDnd.ts
import {
  defaultDropAnimation,
  KeyboardSensor,
  MouseSensor,
  pointerWithin,
  TouchSensor,
  useSensor,
  useSensors,
  type Active,
  type CollisionDetection,
  type DragEndEvent,
  type DragMoveEvent,
  type DragStartEvent,
  type DropAnimation,
  type Over,
} from "@dnd-kit/core";
import { useEffect, useRef, useState } from "react";

import type {
  EntryPlacement,
  PlannerActions,
  PlannerEntry,
  PlannerTask,
} from "../data/plannerData.ts";
import {
  calendarDropTime,
  dropReturnsToSource,
  planListDrop,
  planScheduleDrop,
  queueDropTarget,
  type DragSource,
  type DropPlan,
  type DropTarget,
} from "@t3tools/shared/planner/dndPlanning";
import type { ListDropIndicator } from "./TaskList.tsx";
import type { CalendarDropIndicator } from "./WeekCalendar.tsx";
import type { QueueDropIndicator, WeekSelection } from "./WeekQueue.tsx";

export type ActiveDrag =
  | { readonly kind: "task"; readonly task: PlannerTask }
  | { readonly kind: "entry"; readonly entry: PlannerEntry; readonly count: number };

export interface DropIndicators {
  readonly list: ListDropIndicator | null;
  readonly queue: QueueDropIndicator | null;
  readonly calendar: CalendarDropIndicator | null;
}

const NO_INDICATORS: DropIndicators = { list: null, queue: null, calendar: null };

interface RectBounds {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

interface DragData {
  readonly type?: string;
  readonly taskId?: string;
  readonly entryId?: string;
  readonly date?: string;
}

interface DragState {
  source: DragSource;
  startY: number;
  grabOffsetY: number;
  pointerY: number | null;
  stopTracking: () => void;
}

function pointInsideBounds(
  point: { readonly x: number; readonly y: number },
  bounds: RectBounds,
): boolean {
  return (
    point.x >= bounds.left &&
    point.x <= bounds.right &&
    point.y >= bounds.top &&
    point.y <= bounds.bottom
  );
}

function isPointClippedByScrollAncestors(
  node: HTMLElement | null,
  boundaryNode: HTMLElement | null,
  point: { readonly x: number; readonly y: number },
): boolean {
  if (!node || typeof getComputedStyle !== "function") return false;
  for (let parent = node.parentElement; parent; parent = parent.parentElement) {
    const style = getComputedStyle(parent);
    if (
      /auto|scroll|hidden|clip/.test(style.overflowX) ||
      /auto|scroll|hidden|clip/.test(style.overflowY)
    ) {
      if (!pointInsideBounds(point, parent.getBoundingClientRect())) return true;
    }
    if (parent === boundaryNode) break;
  }
  return false;
}

/**
 * Clips `pointerWithin` to the planner root and scroll containers, so week
 * columns scrolled out of view never take a drop meant for what is visible.
 */
export function makePlannerCollisionDetection(
  getBoundary: () => { readonly node: HTMLElement | null; readonly rect: RectBounds } | null,
): CollisionDetection {
  return (args) => {
    const point = args.pointerCoordinates;
    const boundary = getBoundary();
    if (point && boundary && !pointInsideBounds(point, boundary.rect)) return [];
    const collisions = pointerWithin(args);
    if (!point || collisions.length === 0) return collisions;
    return collisions.filter((collision) => {
      const container = collision.data?.droppableContainer as
        | { readonly node?: { readonly current: HTMLElement | null } }
        | undefined;
      return !isPointClippedByScrollAncestors(
        container?.node?.current ?? null,
        boundary?.node ?? null,
        point,
      );
    });
  };
}

function clientPoint(event: Event | null): { readonly x: number; readonly y: number } | null {
  if (!event) return null;
  if (
    "clientX" in event &&
    typeof event.clientX === "number" &&
    "clientY" in event &&
    typeof event.clientY === "number"
  ) {
    return { x: event.clientX, y: event.clientY };
  }
  if (typeof TouchEvent !== "undefined" && event instanceof TouchEvent) {
    const touch = event.touches[0] ?? event.changedTouches[0];
    return touch ? { x: touch.clientX, y: touch.clientY } : null;
  }
  return null;
}

/** The dragged entry, and the selected block with it when it is selected. */
function entrySource(
  data: DragData,
  selection: WeekSelection,
  days: ReadonlyMap<string, readonly PlannerEntry[]>,
): DragSource | null {
  if (!data.entryId || !data.date) return null;
  const ids =
    selection.active && selection.ids.has(data.entryId)
      ? [...days.keys()]
          .toSorted()
          .flatMap((date) => (days.get(date) ?? []).map((entry) => entry.id))
          .filter((id) => selection.ids.has(id))
      : [data.entryId];
  return { kind: "entry", entryId: data.entryId, date: data.date, ids };
}

function queueTarget(date: string, pointerY: number): DropTarget {
  // The cards' live boxes: dnd-kit measures droppables once per drag, and the
  // drop line moves the cards below it while it shows.
  const cards = [...document.querySelectorAll(`[data-queue-date="${date}"] [data-entry-id]`)].map(
    (node) => {
      const box = node.getBoundingClientRect();
      return { id: node.getAttribute("data-entry-id") ?? "", top: box.top, height: box.height };
    },
  );
  return queueDropTarget(date, pointerY, cards);
}

function calendarTarget(
  date: string,
  over: Over,
  current: DragState,
  pointerY: number,
  slotHeight: number,
): DropTarget {
  // dnd-kit's rects are not plain viewport coordinates inside the scrolled
  // (and auto-scrolling) calendar; read the column itself.
  const column = document.querySelector(`[data-calendar-day="${date}"]`)?.getBoundingClientRect();
  return {
    kind: "calendar-day",
    date,
    startTime: calendarDropTime({
      pointerY,
      grabOffsetY: current.grabOffsetY,
      columnTop: column?.top ?? over.rect.top,
      columnHeight: column?.height ?? over.rect.height,
      slotHeight,
    }),
  };
}

function indicatorsOf(plan: DropPlan | null, target: DropTarget | null): DropIndicators {
  if (!plan || !target) return NO_INDICATORS;
  switch (target.kind) {
    case "list-item":
      return { ...NO_INDICATORS, list: { taskId: target.taskId, position: "above" } };
    case "list-bottom":
      return plan.kind === "reorder" && plan.afterTaskId
        ? { ...NO_INDICATORS, list: { taskId: plan.afterTaskId, position: "below" } }
        : NO_INDICATORS;
    case "queue-entry":
      return { ...NO_INDICATORS, queue: { date: target.date, beforeEntryId: target.entryId } };
    case "queue-column":
      return { ...NO_INDICATORS, queue: { date: target.date, beforeEntryId: null } };
    case "calendar-day":
      return { ...NO_INDICATORS, calendar: { date: target.date, startTime: target.startTime } };
  }
}

function runPlan(plan: DropPlan, store: PlannerActions, onBlockMoved: () => void) {
  // dndPlanning's placements carry plain string ids; the server's are branded.
  const placement =
    "placement" in plan ? (plan.placement as EntryPlacement | undefined) : undefined;
  const timing = {
    ...(placement ? { placement } : {}),
    ...("startTime" in plan && plan.startTime ? { startTime: plan.startTime } : {}),
  };
  switch (plan.kind) {
    case "reorder":
      void store.reorder([plan.taskId], {
        ...(plan.beforeTaskId ? { beforeTaskId: plan.beforeTaskId } : {}),
        ...(plan.afterTaskId ? { afterTaskId: plan.afterTaskId } : {}),
      });
      return;
    case "add":
      void store.addEntries({ taskIds: [plan.taskId], date: plan.date, ...timing });
      return;
    case "move":
      void store.moveEntries({ ids: plan.ids, date: plan.date, ...timing });
      if (plan.ids.length > 1) onBlockMoved();
      return;
  }
}

/**
 * The planner's one DndContext: list rows reorder and drop onto days; entries
 * move between days and onto calendar times, as a block when selected.
 * Decisions are in `dndPlanning.ts`.
 */
export function usePlannerDnd(input: {
  readonly store: PlannerActions;
  readonly tasks: ReadonlyMap<string, PlannerTask>;
  readonly days: ReadonlyMap<string, readonly PlannerEntry[]>;
  /** The visible list's order; null in the archive view, which does not reorder. */
  readonly listIds: readonly string[] | null;
  readonly selection: WeekSelection;
  readonly onBlockMoved: () => void;
  readonly slotHeight: number;
  /** Clips droppable hit-testing to the planner. */
  readonly plannerRoot: HTMLElement | null;
}) {
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } }),
    useSensor(KeyboardSensor),
  );
  const [active, setActive] = useState<ActiveDrag | null>(null);
  const [indicators, setIndicators] = useState<DropIndicators>(NO_INDICATORS);
  // Read by DragOverlay in the render that ends the drag, so set it in onDragEnd.
  const [dropAnimation, setDropAnimation] = useState<DropAnimation | null>(defaultDropAnimation);
  const drag = useRef<DragState | null>(null);
  const { plannerRoot } = input;
  const collisionDetection = makePlannerCollisionDetection(() =>
    plannerRoot ? { node: plannerRoot, rect: plannerRoot.getBoundingClientRect() } : null,
  );

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- releases the window pointer listeners if unmounted mid-drag
  useEffect(
    () => () => {
      drag.current?.stopTracking();
      drag.current = null;
    },
    [],
  );

  const sourceOf = (activeItem: Active): DragSource | null => {
    const data = activeItem.data.current as DragData | undefined;
    if (data?.type === "task" && data.taskId) return { kind: "task", taskId: data.taskId };
    if (data?.type === "entry") return entrySource(data, input.selection, input.days);
    return null;
  };

  const targetOf = (over: Over | null, deltaY: number): DropTarget | null => {
    const data = over?.data.current as DragData | undefined;
    const current = drag.current;
    if (!over || !data) return null;
    const pointerY = current ? (current.pointerY ?? current.startY + deltaY) : 0;
    switch (data.type) {
      case "task-list-item":
        return data.taskId ? { kind: "list-item", taskId: data.taskId } : null;
      case "list-bottom":
        return { kind: "list-bottom" };
      case "queue-column":
        return data.date && current ? queueTarget(data.date, pointerY) : null;
      case "calendar-day":
        return data.date && current
          ? calendarTarget(data.date, over, current, pointerY, input.slotHeight)
          : null;
      default:
        return null;
    }
  };

  const plan = (source: DragSource, target: DropTarget | null): DropPlan | null => {
    if (!target) return null;
    if (target.kind === "list-item" || target.kind === "list-bottom") {
      if (source.kind !== "task" || input.listIds === null) return null;
      return planListDrop(input.listIds, source.taskId, target, true);
    }
    const entryIdsByDate = new Map(
      [...input.days].map(([date, entries]) => [date, entries.map((entry) => entry.id)]),
    );
    return planScheduleDrop(source, target, entryIdsByDate);
  };

  const onDragStart = (event: DragStartEvent) => {
    setDropAnimation(defaultDropAnimation);
    const source = sourceOf(event.active);
    if (!source) return;
    const start = clientPoint(event.activatorEvent);
    const startY = start?.y ?? 0;
    const card =
      source.kind === "entry" && String(event.active.id).startsWith("calendar-entry:")
        ? document.querySelector(`[data-calendar-day] [data-entry-id="${source.entryId}"]`)
        : null;
    const track = (moveEvent: Event) => {
      const point = clientPoint(moveEvent);
      if (point && drag.current) drag.current.pointerY = point.y;
    };
    if (start) {
      window.addEventListener("pointermove", track, { capture: true, passive: true });
      window.addEventListener("touchmove", track, { capture: true, passive: true });
    }
    drag.current = {
      source,
      startY,
      grabOffsetY: card ? startY - card.getBoundingClientRect().top : 0,
      pointerY: null,
      stopTracking: () => {
        if (!start) return;
        window.removeEventListener("pointermove", track, { capture: true });
        window.removeEventListener("touchmove", track, { capture: true });
      },
    };
    if (source.kind === "task") {
      const task = input.tasks.get(source.taskId);
      if (task) setActive({ kind: "task", task });
    } else {
      const entry = input.days.get(source.date)?.find(({ id }) => id === source.entryId);
      if (entry) setActive({ kind: "entry", entry, count: source.ids.length });
    }
  };

  const onDragMove = (event: DragMoveEvent) => {
    const current = drag.current;
    if (!current) return;
    const target = targetOf(event.over, event.delta.y);
    const next = indicatorsOf(plan(current.source, target), target);
    setIndicators((previous) =>
      JSON.stringify(previous) === JSON.stringify(next) ? previous : next,
    );
  };

  const reset = () => {
    drag.current?.stopTracking();
    drag.current = null;
    setActive(null);
    setIndicators(NO_INDICATORS);
  };

  const onDragEnd = (event: DragEndEvent) => {
    const current = drag.current;
    if (!current) return;
    const planned = plan(current.source, targetOf(event.over, event.delta.y));
    if (!dropReturnsToSource(planned)) setDropAnimation(null);
    reset();
    if (planned) runPlan(planned, input.store, input.onBlockMoved);
  };

  return {
    sensors,
    collisionDetection,
    active,
    indicators,
    dropAnimation,
    handlers: { onDragStart, onDragMove, onDragOver: onDragMove, onDragEnd, onDragCancel: reset },
  };
}
