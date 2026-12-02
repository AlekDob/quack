import type { MenuAction } from "@react-native-menu/menu";
import type { EnvironmentId, QuackTask, QuackTaskKind } from "@t3tools/contracts";
import { dateRange, todayKey } from "@t3tools/shared/planner/dates";
import { titleEditResult } from "@t3tools/shared/planner/titleEdit";
import { msg, useGT, useMessages } from "gt-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { AppText as Text } from "../../../components/ui/AppText";
import { ControlPill } from "../../../components/ui/ControlPill";
import * as Dialog from "../../../components/ui/Dialog";
import { EmptyState } from "../../../components/ui/EmptyState";
import { SegmentedControl } from "../../../components/ui/SegmentedControl";
import { useQuackEnvironmentId } from "../../../state/quack";
import { QuackSkeleton } from "../QuackSkeleton";
import { PlannerRow, PlannerRowMenu } from "./PlannerRow";
import {
  dayMenuAction,
  dayOfAction,
  queueOf,
  useDayLabel,
  usePlannerWrites,
  useQuackTasks,
  type PlannerWrites,
} from "./plannerData";

const KINDS = [
  { value: "task", label: msg("Tasks", { $context: "Quack: the person's to-do list" }) },
  {
    value: "routine",
    label: msg("Routines", { $context: "Quack: the person's repeating to-dos" }),
  },
] as const satisfies ReadonlyArray<{ readonly value: QuackTaskKind; readonly label: string }>;

/** Quack's queue: the open tasks or routines, in the order the person gave them on the computer. */
export function TaskQueue() {
  const gt = useGT();
  const environmentId = useQuackEnvironmentId();
  const { tasks, error } = useQuackTasks(environmentId, false);
  if (error !== null && tasks === null) {
    return <Text className="px-5 py-3 text-sm text-danger-foreground">{error}</Text>;
  }
  if (environmentId === null || tasks === null) {
    return <QuackSkeleton label={gt("Loading your tasks")} rows={5} />;
  }
  return <LoadedQueue environmentId={environmentId} tasks={tasks} />;
}

function LoadedQueue(props: {
  readonly environmentId: EnvironmentId;
  readonly tasks: ReadonlyArray<QuackTask>;
}) {
  const writes = usePlannerWrites(props.environmentId);
  const [kind, setKind] = useState<QuackTaskKind>("task");
  const addTask = useAddTask(writes, kind);
  const open = queueOf(props.tasks, kind, false);
  return (
    <View>
      <QueueHeader kind={kind} onKind={setKind} onAdd={addTask} />
      {open.length === 0 ? (
        <EmptyQueue kind={kind} />
      ) : (
        open.map((task) => <OpenTaskRow key={task.id} task={task} writes={writes} />)
      )}
      <FinishedTasks {...props} kind={kind} writes={writes} />
    </View>
  );
}

function QueueHeader(props: {
  readonly kind: QuackTaskKind;
  readonly onKind: (kind: QuackTaskKind) => void;
  readonly onAdd: () => void;
}) {
  const gt = useGT();
  const m = useMessages();
  return (
    <View className="flex-row items-center gap-3 px-4 pb-1 pt-2">
      <SegmentedControl
        className="flex-1"
        size="compact"
        options={KINDS.map((option) => ({ ...option, label: m(option.label) }))}
        selected={props.kind}
        onSelect={props.onKind}
      />
      <ControlPill
        icon="plus"
        accessibilityLabel={props.kind === "task" ? gt("New task") : gt("New routine")}
        onPress={props.onAdd}
      />
    </View>
  );
}

function EmptyQueue(props: { readonly kind: QuackTaskKind }) {
  const gt = useGT();
  return (
    <EmptyState
      variant="plain"
      title={props.kind === "task" ? gt("No open tasks") : gt("No routines")}
      detail={gt("Add one with the plus button.")}
    />
  );
}

/** The title comes from a system prompt: the phone has no room for an inline field. */
function useAddTask(writes: PlannerWrites, kind: QuackTaskKind) {
  const gt = useGT();
  return () =>
    Dialog.prompt({
      title: kind === "task" ? gt("New task") : gt("New routine"),
      initialValue: "",
      confirmText: gt("Add", { $context: "button that creates the task" }),
      onConfirm: (draft) => {
        const result = titleEditResult(draft, "");
        if (result.kind === "save") writes.createTask(result.title, kind);
      },
    });
}

function useRenameTask(task: QuackTask, writes: PlannerWrites) {
  const gt = useGT();
  const commit = (draft: string) => {
    const result = titleEditResult(draft, task.title);
    if (result.kind === "empty") Dialog.alert(gt("Title cannot be empty"));
    if (result.kind === "save") writes.patchTask(task.id, { title: result.title });
  };
  return () =>
    Dialog.prompt({
      title: gt("Rename task"),
      initialValue: task.title,
      confirmText: gt("Save"),
      onConfirm: commit,
    });
}

// ponytail: the system prompt is one line, so a description's line breaks show flattened while
// editing; a sheet with a multiline field is the upgrade if long descriptions get edited here.
function useDescribeTask(task: QuackTask, writes: PlannerWrites) {
  const gt = useGT();
  return () =>
    Dialog.prompt({
      title: gt("Description"),
      initialValue: task.description,
      confirmText: gt("Save"),
      onConfirm: (description) => {
        if (description !== task.description) writes.patchTask(task.id, { description });
      },
    });
}

function OpenTaskRow(props: { readonly task: QuackTask; readonly writes: PlannerWrites }) {
  const gt = useGT();
  const { task, writes } = props;
  const rename = useRenameTask(task, writes);
  const describe = useDescribeTask(task, writes);
  const actions = useTaskActions();
  const handlers: Readonly<Record<string, () => void>> = {
    rename,
    describe,
    done: () => writes.patchTask(task.id, { status: "Done" }),
    archive: () => writes.patchTask(task.id, { archived: true }),
  };
  const onAction = (id: string) => {
    const day = dayOfAction(id);
    if (day !== null) writes.schedule(task.id, day);
    else handlers[id]?.();
  };
  return (
    <PlannerRow
      title={task.title}
      detail={task.description}
      onPress={rename}
      leading={
        <ControlPill
          icon="circle"
          accessibilityLabel={gt("Mark as done")}
          onPress={handlers.done}
        />
      }
      trailing={<PlannerRowMenu title={task.title} onAction={onAction} actions={actions} />}
    />
  );
}

/** What an open task's menu offers; "Put in calendar" lists the week ahead. */
function useTaskActions(): MenuAction[] {
  const gt = useGT();
  const dayLabel = useDayLabel();
  return [
    { id: "rename", title: gt("Rename"), image: "pencil" },
    { id: "describe", title: gt("Edit description"), image: "text.alignleft" },
    dayMenuAction(gt("Put in calendar"), dateRange(todayKey(), 7), dayLabel),
    { id: "done", title: gt("Mark as done"), image: "checkmark.circle" },
    {
      id: "archive",
      title: gt("Archive", { $context: "verb, archives the task" }),
      image: "archivebox",
    },
  ];
}

/**
 * Done and archived tasks, behind a toggle so the archive loads only when asked for; each one
 * can come back, so marking done or archiving is never a one-way door.
 */
function FinishedTasks(props: {
  readonly environmentId: EnvironmentId;
  readonly tasks: ReadonlyArray<QuackTask>;
  readonly kind: QuackTaskKind;
  readonly writes: PlannerWrites;
}) {
  const gt = useGT();
  const [shown, setShown] = useState(false);
  const archived = useQuackTasks(shown ? props.environmentId : null, true).tasks;
  const finished = queueOf([...props.tasks, ...(archived ?? [])], props.kind, true);
  return (
    <View className="pt-2">
      <Pressable
        accessibilityRole="button"
        onPress={() => setShown(!shown)}
        className="px-5 py-3 active:opacity-60"
      >
        <Text className="text-sm font-t3-medium text-foreground-muted">
          {shown ? gt("Hide done and archived") : gt("Show done and archived")}
        </Text>
      </Pressable>
      {!shown ? null : archived === null ? (
        <QuackSkeleton label={gt("Loading archived tasks")} rows={2} />
      ) : (
        finished.map((task) => <FinishedTaskRow key={task.id} task={task} writes={props.writes} />)
      )}
    </View>
  );
}

/** Restoring brings a task back to the queue: unarchived, and To Do again when it was done. */
function FinishedTaskRow(props: { readonly task: QuackTask; readonly writes: PlannerWrites }) {
  const gt = useGT();
  const { task, writes } = props;
  return (
    <PlannerRow
      title={task.title}
      struck
      leading={
        <ControlPill
          icon="arrow.uturn.backward"
          accessibilityLabel={gt("Restore", { $context: "button that unarchives the task" })}
          onPress={() => writes.patchTask(task.id, { archived: false, status: "To Do" })}
        />
      }
    />
  );
}
