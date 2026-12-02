// Adapted from Up.computer (MIT), packages/tasks-web/src/planner/ui/TaskRow.tsx
import { useDraggable, useDroppable } from "@dnd-kit/core";
import { useGT } from "gt-react";
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  CalendarIcon,
  CircleCheckIcon,
  CircleIcon,
  ListPlusIcon,
  Maximize2Icon,
  MoreHorizontalIcon,
} from "lucide-react";
import { useLayoutEffect, useRef, useState, type MouseEvent } from "react";

import { toastManager } from "~/components/ui/toast";
import { cn } from "~/lib/utils";
import type { PlannerTask } from "../data/plannerData.ts";
import { progressLabel, type ScheduleProgressCount } from "@t3tools/shared/planner/progress";
import { titleEditResult } from "@t3tools/shared/planner/titleEdit";
import { IconAction } from "./IconAction.tsx";
import { usePlanner } from "./plannerContext.ts";
import { pointBelow, type MenuPoint } from "./PointMenu.tsx";
import type { PlannerProject } from "./ProjectChip.tsx";
import { ProjectChip } from "./ProjectChip.tsx";
import {
  ROW_CHIPS_CLASS,
  ROW_CLASS,
  ROW_DRAGGING_CLASS,
  ROW_HOVER_CLASS,
  ROW_TITLE_CLASS,
} from "./rowShell.ts";

export function isFinished(task: PlannerTask) {
  return task.archivedAt !== null || task.status === "Done";
}

/** A task's project; null for No project or one that is gone. */
export function projectOf(
  projectById: ReadonlyMap<string, PlannerProject>,
  projectId: string | null | undefined,
): PlannerProject | null {
  return projectId ? (projectById.get(projectId) ?? null) : null;
}

/** The caret nearest a viewport point, or null when the browser cannot tell. */
function caretRangeAt(x: number, y: number): Range | null {
  if (typeof document.caretPositionFromPoint === "function") {
    const position = document.caretPositionFromPoint(x, y);
    if (!position) return null;
    const range = document.createRange();
    range.setStart(position.offsetNode, position.offset);
    return range;
  }
  return document.caretRangeFromPoint(x, y);
}

/**
 * The title, edited in place; Enter saves, Escape cancels. Editing turns the
 * same element plain-text editable, so the row keeps its size and the caret
 * lands where the person clicked.
 */
function TitleArea(props: {
  readonly title: string;
  readonly done: boolean;
  readonly editing: boolean;
  readonly onEditingChange: (editing: boolean) => void;
  readonly onSave: (title: string) => void;
}) {
  const gt = useGT();
  const ref = useRef<HTMLDivElement>(null);
  const clickPoint = useRef<{ x: number; y: number } | null>(null);
  const active = useRef(false);
  // The text is owned here, not by React, so the browser's edits never fight a
  // React text node; a remote rename waits until the edit ends.
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- writes the title into the contentEditable DOM node React does not own
  useLayoutEffect(() => {
    if (!props.editing && ref.current) ref.current.textContent = props.title;
  }, [props.editing, props.title]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- focuses the DOM node and places the browser caret where the person clicked
  useLayoutEffect(() => {
    const element = ref.current;
    if (!props.editing || !element) return;
    active.current = true;
    element.focus({ preventScroll: true });
    const point = clickPoint.current;
    const range = point ? caretRangeAt(point.x, point.y) : null;
    const caret = document.createRange();
    if (range && element.contains(range.startContainer)) {
      caret.setStart(range.startContainer, range.startOffset);
    } else {
      caret.selectNodeContents(element);
      caret.collapse(false);
    }
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(caret);
  }, [props.editing]);
  const finish = () => {
    active.current = false;
    props.onEditingChange(false);
  };
  const save = () => {
    if (!active.current) return;
    const result = titleEditResult(ref.current?.textContent ?? "", props.title);
    if (result.kind === "empty") {
      toastManager.add({ type: "warning", title: gt("Title cannot be empty") });
      return;
    }
    if (result.kind === "save") props.onSave(result.title);
    finish();
  };
  return (
    <div
      ref={ref}
      className={cn(
        ROW_TITLE_CLASS,
        "min-h-[1lh] cursor-text whitespace-pre-wrap outline-none",
        props.done && "text-muted-foreground line-through",
      )}
      {...(props.editing
        ? {
            contentEditable: "plaintext-only" as const,
            role: "textbox",
            "aria-label": gt("Task title"),
          }
        : {})}
      onClick={(event) => {
        event.stopPropagation();
        if (props.editing) return;
        clickPoint.current = { x: event.clientX, y: event.clientY };
        props.onEditingChange(true);
      }}
      onBlur={save}
      onKeyDown={(event) => {
        if (!props.editing) return;
        event.stopPropagation();
        if (event.key === "Enter" && !event.nativeEvent.isComposing) {
          event.preventDefault();
          save();
        } else if (event.key === "Escape") {
          event.preventDefault();
          finish();
        }
      }}
      onPointerDown={(event) => {
        if (props.editing) event.stopPropagation();
      }}
    />
  );
}

/** Done, archive or restore, as on a row and in the detail window. */
export function TaskStateActions(props: { readonly task: PlannerTask }) {
  const gt = useGT();
  const { store } = usePlanner();
  const { task } = props;
  if (isFinished(task))
    return (
      <IconAction
        label={gt("Restore", { $context: "button that unarchives the task" })}
        variant="outline"
        onClick={() => void store.restore([task.id])}
      >
        <ArchiveRestoreIcon />
      </IconAction>
    );
  return (
    <>
      <IconAction
        label={gt("Mark as done")}
        variant="outline"
        onClick={() => void store.markDone([task.id])}
      >
        <CircleCheckIcon />
      </IconAction>
      <IconAction
        label={gt("Archive", { $context: "button that archives the task" })}
        variant="outline"
        onClick={() => void store.archive([task.id])}
      >
        <ArchiveIcon />
      </IconAction>
    </>
  );
}

/** "Add to queue" for the marked day, shown in queue view only. */
export function AddToQueueAction(props: {
  readonly taskIds: readonly string[];
  readonly queueDate: string | null;
  readonly disabled?: boolean;
  readonly onDone?: () => void;
}) {
  const gt = useGT();
  const { store, preferences } = usePlanner();
  const { queueDate } = props;
  if (!queueDate || preferences.weekViewMode !== "queue") return null;
  return (
    <IconAction
      label={gt("Add to queue for {date}", { date: queueDate })}
      variant="outline"
      disabled={props.disabled}
      onClick={() => {
        props.onDone?.();
        void store.addEntries({ taskIds: props.taskIds, date: queueDate });
      }}
    >
      <ListPlusIcon />
    </IconAction>
  );
}

export interface TaskRowProps {
  readonly task: PlannerTask;
  readonly progress: ScheduleProgressCount | undefined;
  readonly selectMode: boolean;
  readonly selected: boolean;
  /** The day header the person marked; shows "Add to queue" in queue view. */
  readonly queueDate: string | null;
  readonly indicator: "above" | "below" | null;
  readonly onToggleSelected: (taskId: string) => void;
  readonly onMenu: (task: PlannerTask, point: MenuPoint) => void;
}

/** A list row that drags into the list order and onto days. */
export function TaskRow(props: TaskRowProps) {
  const gt = useGT();
  const { task } = props;
  const { store, windows, projects, preferences } = usePlanner();
  const [editing, setEditing] = useState(false);
  const drag = useDraggable({
    id: `task-list-${task.id}`,
    data: { type: "task", taskId: task.id },
    disabled: editing,
  });
  const drop = useDroppable({
    id: `task-list-${task.id}`,
    data: { type: "task-list-item", taskId: task.id },
  });
  const openMenu = (event: MouseEvent) => {
    event.preventDefault();
    props.onMenu(task, { x: event.clientX, y: event.clientY });
  };
  const progress = progressLabel(props.progress);
  const showProgress = preferences.showProgress && progress !== null;
  const line = <div className="mx-4 my-1 h-px bg-border" />;
  return (
    <>
      {props.indicator === "above" ? line : null}
      <div
        ref={(node) => {
          drag.setNodeRef(node);
          drop.setNodeRef(node);
        }}
        {...(editing ? {} : drag.attributes)}
        {...(editing ? {} : drag.listeners)}
        className={cn(
          ROW_CLASS,
          editing ? "cursor-text" : "cursor-grab",
          drag.isDragging ? ROW_DRAGGING_CLASS : ROW_HOVER_CLASS,
        )}
        data-task-id={task.id}
        onContextMenu={openMenu}
      >
        <TitleArea
          title={task.title}
          done={isFinished(task)}
          editing={editing}
          onEditingChange={setEditing}
          onSave={(title) => void store.updateTask(task.id, { title })}
        />
        <div className={ROW_CHIPS_CLASS}>
          <ProjectChip
            projects={projects}
            value={task.projectId}
            onChange={(projectId) => void store.updateTask(task.id, { projectId })}
          />
          <TaskStateActions task={task} />
          <AddToQueueAction taskIds={[task.id]} queueDate={props.queueDate} />
          <IconAction
            label={progress ? gt("Schedule ({progress})", { progress }) : gt("Schedule")}
            variant="outline"
            size={showProgress ? "xs" : "icon-xs"}
            onClick={() => windows.openDetail(task.id, "instances")}
          >
            <CalendarIcon />
            {showProgress ? <span>{progress}</span> : null}
          </IconAction>
          {props.selectMode ? (
            <IconAction
              label={props.selected ? gt("Deselect") : gt("Select")}
              variant="outline"
              pressed={props.selected}
              onClick={() => props.onToggleSelected(task.id)}
            >
              {props.selected ? <CircleCheckIcon /> : <CircleIcon />}
            </IconAction>
          ) : (
            <>
              <IconAction
                label={gt("Open details")}
                variant="outline"
                onClick={() => windows.openDetail(task.id)}
              >
                <Maximize2Icon />
              </IconAction>
              <IconAction
                label={gt("More actions")}
                variant="outline"
                onClick={(event) => props.onMenu(task, pointBelow(event.currentTarget))}
              >
                <MoreHorizontalIcon />
              </IconAction>
            </>
          )}
        </div>
      </div>
      {props.indicator === "below" ? line : null}
    </>
  );
}
