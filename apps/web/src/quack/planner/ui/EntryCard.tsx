// Adapted from Up.computer (MIT), packages/tasks-web/src/planner/ui/EntryCard.tsx
import { useDraggable, type DraggableSyntheticListeners } from "@dnd-kit/core";
import { useGT, useLocale, useMessages } from "gt-react";
import {
  CheckIcon,
  CircleCheckIcon,
  CircleIcon,
  MoreHorizontalIcon,
  SquareIcon,
} from "lucide-react";
import {
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";

import { Skeleton } from "~/components/ui/skeleton";
import { cn } from "~/lib/utils";
import type { PlannerEntry, PlannerTask } from "../data/plannerData.ts";
import type { CalendarPosition } from "@t3tools/shared/planner/calendarLayout";
import { entryTimingLabel, minutesToPixels, resizedDuration } from "@t3tools/shared/planner/time";
import { IconAction } from "./IconAction.tsx";
import { usePlanner } from "./plannerContext.ts";
import { pointBelow, type MenuPoint } from "./PointMenu.tsx";
import { projectStripeClassName, projectTintClassName } from "./projectStripe.ts";
import { isFinished, projectOf } from "./TaskRow.tsx";

export interface EntryCardHandlers {
  readonly onToggleStatus: (entry: PlannerEntry) => void;
  readonly onMenu: (entry: PlannerEntry, point: MenuPoint) => void;
  readonly onOpen: (entry: PlannerEntry) => void;
  readonly onToggleSelected: (entryId: string) => void;
}

/** Drag data of an entry card; the drag hook adds the selection's ids. */
export interface EntryDragData {
  readonly type: "entry";
  readonly entryId: string;
  readonly date: string;
}

const handled = (entry: PlannerEntry) => entry.status !== "open";

/**
 * A click or Enter on the card opens its task; dnd-kit swallows the click that
 * ends a drag. Space still starts a keyboard drag, and Enter drops one.
 */
function openHandlers(open: (() => void) | null, listeners: DraggableSyntheticListeners) {
  return {
    onClick: () => open?.(),
    onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => {
      if (open && event.key === "Enter" && event.target === event.currentTarget) {
        event.preventDefault();
        open();
        return;
      }
      listeners?.onKeyDown?.(event);
    },
  };
}

/**
 * A card's surface and its hover actions' backing. "modern" tints the card
 * with its project's color, neutral when handled or finished, and has no
 * border; "classic" keeps the bordered card.
 */
function useEntrySurface(entry: PlannerEntry, task: PlannerTask | undefined) {
  const { preferences, projectById } = usePlanner();
  if (preferences.cardStyle === "classic")
    return { card: "border bg-card shadow-xs/5", actions: "bg-card" };
  const muted = !task || handled(entry) || isFinished(task);
  const tint = projectTintClassName(muted ? null : projectOf(projectById, task.projectId));
  return { card: tint, actions: tint };
}

/**
 * The card's look. "modern" has a stripe in the project's color and mutes a
 * handled entry; "classic" strikes it through. A done or archived task is
 * struck through in both.
 */
function EntryBody(props: {
  readonly entry: PlannerEntry;
  readonly task: PlannerTask | undefined;
  readonly compact?: boolean;
  readonly trailing?: ReactNode;
}) {
  const m = useMessages();
  const locale = useLocale();
  const { preferences, projectById } = usePlanner();
  const modern = preferences.cardStyle === "modern";
  const timing = entryTimingLabel(props.entry, locale, m);
  const taskFinished = props.task ? isFinished(props.task) : false;
  const muted = handled(props.entry) || taskFinished;
  return (
    <>
      {modern ? (
        <span
          className={cn(
            "absolute top-1 bottom-1 left-1 w-1 rounded-full",
            muted
              ? "bg-muted-foreground/30"
              : projectStripeClassName(projectOf(projectById, props.task?.projectId)),
          )}
        />
      ) : null}
      <div className={cn("relative flex min-w-0 items-center gap-1", modern && "pl-2")}>
        <div className="min-w-0 flex-1">
          <div
            className={cn(
              "break-words text-xs font-medium leading-tight",
              props.compact && "truncate",
              muted ? "text-muted-foreground" : "text-foreground",
              (taskFinished || (!modern && handled(props.entry))) && "line-through",
            )}
          >
            {props.task?.title ?? <Skeleton className="h-3 w-24" />}
          </div>
          {timing && !props.compact ? (
            <div className="mt-0.5 text-xs text-muted-foreground tabular-nums">{timing}</div>
          ) : null}
        </div>
        {props.trailing}
      </div>
    </>
  );
}

function EntryButtons(props: {
  readonly entry: PlannerEntry;
  /** The card's surface, so the actions hide the title they cover. */
  readonly surface: string;
  readonly selectMode: boolean;
  readonly selected: boolean;
  readonly handlers: EntryCardHandlers;
}) {
  const gt = useGT();
  const { entry, handlers } = props;
  if (props.selectMode)
    return (
      <IconAction
        label={props.selected ? gt("Deselect") : gt("Select")}
        size="icon-micro"
        pressed={props.selected}
        onClick={(event) => {
          event.stopPropagation();
          handlers.onToggleSelected(entry.id);
        }}
      >
        {props.selected ? <CheckIcon /> : <SquareIcon />}
      </IconAction>
    );
  return (
    // Always visible on touch screens; on mouse screens they overlay the title's end on hover.
    <span
      className={cn(
        "flex shrink-0 items-center rounded-md opacity-100 transition-opacity md:absolute md:top-1/2 md:right-0 md:-translate-y-1/2 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100",
        props.surface,
      )}
    >
      <IconAction
        label={entry.status === "done" ? gt("Mark as not done") : gt("Mark as done")}
        size="icon-micro"
        onClick={(event) => {
          event.stopPropagation();
          handlers.onToggleStatus(entry);
        }}
      >
        {entry.status === "done" ? <CircleCheckIcon /> : <CircleIcon />}
      </IconAction>
      <IconAction
        label={gt("More options")}
        size="icon-micro"
        onClick={(event) => {
          event.stopPropagation();
          handlers.onMenu(entry, pointBelow(event.currentTarget));
        }}
      >
        <MoreHorizontalIcon />
      </IconAction>
    </span>
  );
}

interface CardProps {
  readonly entry: PlannerEntry;
  readonly task: PlannerTask | undefined;
  readonly selectMode: boolean;
  readonly selected: boolean;
  readonly handlers: EntryCardHandlers;
}

/** What a card shares in both views: drag, open, right-click and its classes. */
function useCardShell(props: CardProps, idPrefix: string, disabled: boolean) {
  const { entry, handlers } = props;
  const surface = useEntrySurface(entry, props.task);
  const blocked = props.selectMode && !props.selected;
  const drag = useDraggable({
    id: `${idPrefix}:${entry.id}`,
    data: { type: "entry", entryId: entry.id, date: entry.date } satisfies EntryDragData,
    disabled: disabled || blocked,
  });
  return {
    surface,
    setNodeRef: drag.setNodeRef,
    className: cn(
      surface.card,
      drag.isDragging && "opacity-40",
      blocked && "opacity-50",
      blocked ? "cursor-not-allowed" : "cursor-grab",
    ),
    nodeProps: {
      ...drag.attributes,
      ...drag.listeners,
      "data-entry-id": entry.id,
      ...openHandlers(
        props.selectMode || drag.isDragging ? null : () => handlers.onOpen(entry),
        drag.listeners,
      ),
      onContextMenu: (event: MouseEvent) => {
        if (props.selectMode) return;
        event.preventDefault();
        handlers.onMenu(entry, { x: event.clientX, y: event.clientY });
      },
    },
    buttons: (
      <EntryButtons
        entry={entry}
        surface={surface.actions}
        selectMode={props.selectMode}
        selected={props.selected}
        handlers={handlers}
      />
    ),
  };
}

/** A card in a day column, dragged within and across days. */
export function QueueEntryCard(props: CardProps) {
  // Its day column is the drop target; where in the column follows the pointer.
  const { setNodeRef, nodeProps, className, buttons } = useCardShell(props, "queue-entry", false);
  return (
    <div
      ref={setNodeRef}
      {...nodeProps}
      className={cn("group relative rounded-md px-2 py-1.5", className)}
    >
      <EntryBody entry={props.entry} task={props.task} trailing={buttons} />
    </div>
  );
}

/** Follows the pointer on the resize handle and reports the new duration on release. */
function useResize(
  props: { readonly position: CalendarPosition; readonly duration: number },
  slotHeight: number,
  onResize: (durationMinutes: number) => void,
) {
  const [previewHeight, setPreviewHeight] = useState<number | null>(null);
  const start = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.stopPropagation();
    event.preventDefault();
    const target = event.currentTarget;
    const pointerId = event.pointerId;
    target.setPointerCapture(pointerId);
    const startY = event.clientY;
    const startHeight = props.position.height;
    let duration = props.duration;
    setPreviewHeight(startHeight);
    const move = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== pointerId) return;
      duration = resizedDuration(startHeight, moveEvent.clientY - startY, slotHeight);
      setPreviewHeight(minutesToPixels(duration, slotHeight));
    };
    const end = (endEvent: PointerEvent) => {
      if (endEvent.pointerId !== pointerId) return;
      target.removeEventListener("pointermove", move);
      target.removeEventListener("pointerup", end);
      target.removeEventListener("pointercancel", end);
      setPreviewHeight(null);
      if (endEvent.type === "pointerup" && duration !== props.duration) onResize(duration);
    };
    target.addEventListener("pointermove", move);
    target.addEventListener("pointerup", end);
    target.addEventListener("pointercancel", end);
  };
  return { previewHeight, start };
}

/** A timed card in the calendar, moved to another time or resized. */
export function CalendarEntryCard(
  props: CardProps & {
    readonly position: CalendarPosition;
    readonly duration: number;
    readonly onResize: (entry: PlannerEntry, durationMinutes: number) => void;
  },
) {
  const gt = useGT();
  const { entry, position } = props;
  const { preferences } = usePlanner();
  const resize = useResize(props, preferences.slotHeight, (minutes) =>
    props.onResize(entry, minutes),
  );
  const { setNodeRef, nodeProps, className, buttons } = useCardShell(
    props,
    "calendar-entry",
    resize.previewHeight !== null,
  );
  const height = resize.previewHeight ?? position.height;
  const style: CSSProperties = {
    top: position.top,
    height,
    left: `${position.leftPct}%`,
    width: `${position.widthPct}%`,
    zIndex: 10 + position.laneIndex,
  };
  return (
    <div
      ref={setNodeRef}
      {...nodeProps}
      style={style}
      className={cn("group absolute overflow-hidden rounded-md px-1.5 py-1", className)}
    >
      <EntryBody entry={entry} task={props.task} compact={height < 28} trailing={buttons} />
      {props.selectMode ? null : (
        <div
          className="absolute right-1 bottom-0 left-1 h-2 cursor-ns-resize touch-none"
          role="separator"
          aria-label={gt("Drag to change the duration")}
          onPointerDown={resize.start}
          // Pointer capture sends the click that ends a resize here; it must not open the card.
          onClick={(event) => event.stopPropagation()}
          onMouseDown={(event) => event.stopPropagation()}
          onTouchStart={(event) => event.stopPropagation()}
        />
      )}
    </div>
  );
}

/** What follows the pointer while dragging entries; a count badge for several. */
export function EntryDragPreview(props: {
  readonly entry: PlannerEntry;
  readonly task: PlannerTask | undefined;
  readonly count: number;
}) {
  const surface = useEntrySurface(props.entry, props.task);
  return (
    <div
      className={cn(
        "pointer-events-none relative w-40 rounded-md border px-2 py-1.5 shadow-lg",
        surface.actions,
      )}
    >
      <EntryBody entry={props.entry} task={props.task} />
      {props.count > 1 ? (
        <span className="absolute -right-2 -bottom-2 rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground tabular-nums">
          {props.count}
        </span>
      ) : null}
    </div>
  );
}

/** What follows the pointer while dragging a list row. */
export function TaskDragPreview(props: { readonly task: PlannerTask }) {
  return (
    <div className="pointer-events-none w-64 rounded-xl border bg-card px-3 py-2 shadow-lg">
      <div className="truncate text-sm font-medium text-foreground">{props.task.title}</div>
    </div>
  );
}
