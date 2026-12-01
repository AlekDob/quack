// Adapted from Up.computer (MIT), packages/tasks-web/src/planner/ui/TaskWindows.tsx
import { useGT } from "gt-react";
import { CalendarIcon, MoreHorizontalIcon, XIcon } from "lucide-react";
import { useState } from "react";

import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "~/components/ui/dialog";
import { Menu, MenuItem, MenuPopup, MenuSeparator, MenuTrigger } from "~/components/ui/menu";
import { Skeleton } from "~/components/ui/skeleton";
import { toastManager } from "~/components/ui/toast";
import type { PlannerSnapshot } from "../data/plannerData.ts";
import { countProgress, progressLabel, weekRangeOf } from "../logic/progress.ts";
import { clearDraft, readDraft, useDraft } from "../windows/draftStore.ts";
import type { PlannerWindow } from "../windows/windowStore.ts";
import { DescriptionField } from "./DescriptionField.tsx";
import { FloatingWindow } from "./FloatingWindow.tsx";
import { IconAction } from "./IconAction.tsx";
import { useOpenTaskNote } from "./openTaskNote.ts";
import { usePlanner } from "./plannerContext.ts";
import { ProjectChip } from "./ProjectChip.tsx";
import { ScheduleTable } from "./ScheduleTable.tsx";
import { AddToQueueAction, isFinished, TaskStateActions } from "./TaskRow.tsx";
import { TitleInput } from "./TitleInput.tsx";

/** "Open full screen" for a description: the same field, large, in a dialog. */
function FullScreenDescription(props: {
  readonly open: boolean;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly onOpenChange: (open: boolean) => void;
}) {
  const gt = useGT();
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogPopup className="max-w-4xl">
        <DialogHeader>
          <DialogTitle>{gt("Description")}</DialogTitle>
        </DialogHeader>
        <DialogPanel>
          <DescriptionField value={props.value} onChange={props.onChange} autoFocus rows={20} />
        </DialogPanel>
      </DialogPopup>
    </Dialog>
  );
}

interface WindowFrameProps {
  readonly window: PlannerWindow;
  readonly zIndex: number;
}

function DetailSkeleton() {
  const gt = useGT();
  return (
    <div role="status" aria-label={gt("Loading the task")} className="flex flex-col gap-4">
      <div className="flex gap-1">
        <Skeleton className="h-6 w-24" />
        <Skeleton className="h-6 w-6" />
        <Skeleton className="h-6 w-6" />
      </div>
      <Skeleton className="h-24 w-full" />
    </div>
  );
}

/**
 * A task's window. Project and status save at once, the title on blur, the
 * description when the window closes (X); unsaved text stays in the draft
 * while the window is open, even off /tasks.
 */
function TaskDetailWindow(
  props: WindowFrameProps & {
    readonly taskId: string;
    readonly snapshot: PlannerSnapshot;
    readonly queueDate: string | null;
  },
) {
  const gt = useGT();
  const { store, windows, projects, preferences, today } = usePlanner();
  const openNote = useOpenTaskNote();
  const window = props.window;
  const viewMode = window.kind === "detail" ? window.viewMode : "description";
  const task = props.snapshot.view.tasks.get(props.taskId);
  const entries = props.snapshot.loaded
    ? (props.snapshot.schedules.get(props.taskId) ?? [])
    : undefined;
  const draftKey = `task:${props.taskId}`;
  const [draft, updateDraft] = useDraft(draftKey);
  const [fullScreen, setFullScreen] = useState(false);
  const title = draft.title ?? task?.title ?? "";
  const description = draft.description ?? task?.description ?? "";
  // A routine counts this week, like its list row.
  const week = task?.kind === "routine" ? weekRangeOf(today, preferences.weekStartDay) : undefined;
  const progress = progressLabel(entries ? countProgress(entries, week) : undefined);
  const close = () => {
    clearDraft(draftKey);
    windows.close(window.id);
  };
  const saveTitle = () => {
    const current = readDraft(draftKey).title;
    if (current === undefined || !task) return;
    const next = current.trim();
    if (!next) return;
    clearDraft(draftKey, ["title"]);
    if (next !== task.title) void store.updateTask(task.id, { title: next });
  };
  const saveAndClose = () => {
    if (!task) {
      close();
      return;
    }
    const next = title.trim();
    if (!next) {
      toastManager.add({ type: "warning", title: gt("Please enter a task title") });
      return;
    }
    // The draft store, not this render: Escape can close in the event that
    // ended the field's last edit.
    const latest = readDraft(draftKey).description ?? task.description;
    const patch = {
      ...(next !== task.title ? { title: next } : {}),
      ...(latest !== task.description ? { description: latest } : {}),
    };
    if (Object.keys(patch).length > 0) void store.updateTask(task.id, patch);
    close();
  };

  return (
    <FloatingWindow
      width={560}
      zIndex={props.zIndex}
      position={window.position}
      onFocus={() => windows.focus(window.id)}
      onMove={(position) => windows.move(window.id, position)}
      onDismiss={saveAndClose}
      header={
        <>
          <TitleInput
            value={title}
            placeholder={gt("Enter task title")}
            onChange={(value) => updateDraft({ title: value })}
            onBlur={saveTitle}
          />
          <Menu>
            <MenuTrigger
              render={<Button size="icon-sm" variant="outline" aria-label={gt("More actions")} />}
            >
              <MoreHorizontalIcon />
            </MenuTrigger>
            <MenuPopup align="end">
              <MenuItem
                onClick={() => {
                  windows.setViewMode(window.id, "description");
                  setFullScreen(true);
                }}
              >
                {gt("Open full screen")}
              </MenuItem>
              <MenuItem disabled={!task?.notePath} onClick={() => task && openNote(task)}>
                {gt("Open note")}
              </MenuItem>
              <MenuSeparator />
              {task && isFinished(task) ? (
                <MenuItem onClick={() => void store.restore([task.id])}>
                  {gt("Restore", { $context: "button that unarchives the task" })}
                </MenuItem>
              ) : (
                <MenuItem disabled={!task} onClick={() => void store.archive([props.taskId])}>
                  {gt("Archive task")}
                </MenuItem>
              )}
            </MenuPopup>
          </Menu>
          <IconAction
            label={gt("Save and close")}
            variant="outline"
            size="icon-sm"
            onClick={saveAndClose}
          >
            <XIcon />
          </IconAction>
        </>
      }
    >
      {!task && props.snapshot.loaded ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          {gt("This task no longer exists.")}
        </p>
      ) : !task ? (
        <DetailSkeleton />
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-1">
            <ProjectChip
              projects={projects}
              value={task.projectId}
              onChange={(projectId) => void store.updateTask(task.id, { projectId })}
            />
            <TaskStateActions task={task} />
            <AddToQueueAction taskIds={[task.id]} queueDate={props.queueDate} />
            <IconAction
              label={
                viewMode === "description" ? gt("Show the schedule") : gt("Show the description")
              }
              variant={viewMode === "instances" ? "secondary" : "outline"}
              size={progress ? "xs" : "icon-xs"}
              pressed={viewMode === "instances"}
              onClick={() =>
                windows.setViewMode(
                  window.id,
                  viewMode === "description" ? "instances" : "description",
                )
              }
            >
              <CalendarIcon />
              {progress ? <span>{progress}</span> : null}
            </IconAction>
          </div>
          {viewMode === "description" ? (
            // One field per draft: the full screen dialog takes it over while open.
            fullScreen ? null : (
              <DescriptionField
                value={description}
                onChange={(value) => updateDraft({ description: value })}
              />
            )
          ) : (
            <ScheduleTable taskId={task.id} entries={entries} />
          )}
        </div>
      )}
      <FullScreenDescription
        open={fullScreen}
        value={description}
        onChange={(value) => updateDraft({ description: value })}
        onOpenChange={setFullScreen}
      />
    </FloatingWindow>
  );
}

/** A new task's window: title, project and description; the task goes to the top. */
function CreateTaskWindow(props: WindowFrameProps) {
  const gt = useGT();
  const { store, windows, projects } = usePlanner();
  const window = props.window;
  const initial = window.kind === "create" ? window.initial : {};
  const kind = initial.kind ?? "task";
  const [draft, updateDraft] = useDraft(window.id);
  const [fullScreen, setFullScreen] = useState(false);
  const [saving, setSaving] = useState(false);
  const projectId =
    draft.projectId !== undefined ? draft.projectId || null : (initial.projectId ?? null);
  const close = () => {
    clearDraft(window.id);
    windows.close(window.id);
  };
  const create = async () => {
    const title = (draft.title ?? "").trim();
    if (!title) {
      toastManager.add({
        type: "warning",
        title:
          kind === "routine" ? gt("Please enter a routine title") : gt("Please enter a task title"),
      });
      return;
    }
    setSaving(true);
    const created = await store.createTask({
      title,
      description: draft.description ?? "",
      kind,
      projectId,
      ...(initial.beforeTaskId ? { beforeTaskId: initial.beforeTaskId } : {}),
      ...(initial.afterTaskId ? { afterTaskId: initial.afterTaskId } : {}),
    });
    setSaving(false);
    if (created) close();
  };
  return (
    <FloatingWindow
      width={520}
      zIndex={props.zIndex}
      position={window.position}
      onFocus={() => windows.focus(window.id)}
      onMove={(position) => windows.move(window.id, position)}
      onDismiss={close}
      header={
        <>
          <TitleInput
            value={draft.title ?? ""}
            placeholder={kind === "routine" ? gt("Enter routine title") : gt("Enter task title")}
            onChange={(value) => updateDraft({ title: value })}
          />
          <Menu>
            <MenuTrigger
              render={<Button size="icon-sm" variant="outline" aria-label={gt("More actions")} />}
            >
              <MoreHorizontalIcon />
            </MenuTrigger>
            <MenuPopup align="end">
              <MenuItem onClick={() => setFullScreen(true)}>{gt("Open full screen")}</MenuItem>
            </MenuPopup>
          </Menu>
        </>
      }
      footer={
        <div className="flex gap-2">
          <Button className="flex-1" disabled={saving} onClick={() => void create()}>
            {gt("Create")}
          </Button>
          <Button className="flex-1" variant="outline" onClick={close}>
            {gt("Cancel")}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-1">
          <ProjectChip
            projects={projects}
            value={projectId}
            onChange={(next) => updateDraft({ projectId: next ?? "" })}
          />
        </div>
        {fullScreen ? null : (
          <DescriptionField
            value={draft.description ?? ""}
            onChange={(value) => updateDraft({ description: value })}
          />
        )}
      </div>
      <FullScreenDescription
        open={fullScreen}
        value={draft.description ?? ""}
        onChange={(value) => updateDraft({ description: value })}
        onOpenChange={setFullScreen}
      />
    </FloatingWindow>
  );
}

/** Every open window, stacked by focus order between the page and its dialogs (z 30 to 45). */
export function PlannerWindows(props: {
  readonly windows: readonly PlannerWindow[];
  readonly snapshot: PlannerSnapshot;
  readonly queueDate: string | null;
}) {
  const order = new Map(
    props.windows.toSorted((a, b) => a.z - b.z).map((window, index) => [window.id, index]),
  );
  return props.windows.map((window) => {
    const zIndex = 30 + Math.min(15, order.get(window.id) ?? 0);
    return window.kind === "detail" ? (
      <TaskDetailWindow
        key={window.id}
        window={window}
        zIndex={zIndex}
        taskId={window.taskId}
        snapshot={props.snapshot}
        queueDate={props.queueDate}
      />
    ) : (
      <CreateTaskWindow key={window.id} window={window} zIndex={zIndex} />
    );
  });
}
