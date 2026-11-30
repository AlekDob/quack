import type { EnvironmentId, QuackTask } from "@t3tools/contracts";
import { T, useGT } from "gt-react";
import { ArchiveIcon, CalendarPlusIcon } from "lucide-react";
import { useState } from "react";

import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Input } from "~/components/ui/input";
import { cn } from "~/lib/utils";
import { useAtomCommand } from "~/state/use-atom-command";
import { toIsoDate } from "./calendarWeek";
import { QuackPageShell, QuackRowsSkeleton } from "./QuackPageShell";
import { quackEnvironment, useQuackEnvironmentId, useQuackTasks } from "./state";

/** Quack: the person's tasks, open first, then the done ones. Nothing here starts an agent. */
export function TasksPage() {
  const gt = useGT();
  const environmentId = useQuackEnvironmentId();
  const { tasks } = useQuackTasks(environmentId);
  const open = tasks?.filter((task) => task.status === "To Do") ?? [];
  const done = tasks?.filter((task) => task.status === "Done") ?? [];
  return (
    <QuackPageShell title={gt("Tasks", { $context: "Quack: the person's to-do list" })}>
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4 md:p-6">
        {environmentId === null ? null : <TaskAddForm environmentId={environmentId} />}
        {tasks === null || environmentId === null ? (
          <QuackRowsSkeleton rows={5} label={gt("Loading your tasks")} />
        ) : (
          <>
            <TaskList environmentId={environmentId} tasks={open} empty={gt("No open tasks.")} />
            {done.length > 0 ? (
              <section className="flex flex-col gap-2">
                <h2 className="font-medium text-muted-foreground text-sm">
                  <T>Done</T>
                </h2>
                <TaskList environmentId={environmentId} tasks={done} empty="" />
              </section>
            ) : null}
          </>
        )}
      </div>
    </QuackPageShell>
  );
}

function TaskAddForm({ environmentId }: { environmentId: EnvironmentId }) {
  const gt = useGT();
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  const create = useAtomCommand(quackEnvironment.createTask);
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (title.trim() === "") return;
    void create({ environmentId, input: { title: title.trim(), due: due === "" ? null : due } });
    setTitle("");
    setDue("");
  };
  return (
    <form onSubmit={submit} className="flex flex-wrap gap-2">
      <Input
        className="min-w-48 flex-1"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        placeholder={gt("New task", { $context: "Quack: a to-do item" })}
        maxLength={300}
      />
      <Input
        className="w-40"
        type="date"
        aria-label={gt("Due date")}
        value={due}
        onChange={(event) => setDue(event.target.value)}
      />
      <Button type="submit" disabled={title.trim() === ""}>
        <T>Add</T>
      </Button>
    </form>
  );
}

function TaskList({
  environmentId,
  tasks,
  empty,
}: {
  environmentId: EnvironmentId;
  tasks: ReadonlyArray<QuackTask>;
  empty: string;
}) {
  if (tasks.length === 0)
    return empty === "" ? null : <p className="text-muted-foreground text-sm">{empty}</p>;
  return (
    <ul className="flex flex-col divide-y rounded-lg border">
      {tasks.map((task) => (
        <TaskRow key={task.id} environmentId={environmentId} task={task} />
      ))}
    </ul>
  );
}

function TaskRow({ environmentId, task }: { environmentId: EnvironmentId; task: QuackTask }) {
  const gt = useGT();
  const update = useAtomCommand(quackEnvironment.updateTask);
  const plan = useAtomCommand(quackEnvironment.addToSchedule);
  const done = task.status === "Done";
  const patch = (input: { status?: QuackTask["status"]; archived?: boolean }) =>
    void update({ environmentId, input: { id: task.id, ...input } });
  return (
    <li className="flex min-h-10 items-center gap-3 px-3 py-1.5 text-sm">
      <Checkbox
        checked={done}
        aria-label={done ? gt("Reopen") : gt("Mark as done")}
        onCheckedChange={(checked) => patch({ status: checked ? "Done" : "To Do" })}
      />
      <span className={cn("min-w-0 flex-1 truncate", done && "text-muted-foreground line-through")}>
        {task.title}
      </span>
      {task.due === null ? null : (
        <span className="shrink-0 text-muted-foreground text-xs">{task.due}</span>
      )}
      {done ? null : (
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={gt("Plan for today")}
          title={gt("Plan for today")}
          onClick={() =>
            void plan({ environmentId, input: { taskIds: [task.id], date: toIsoDate(new Date()) } })
          }
        >
          <CalendarPlusIcon />
        </Button>
      )}
      <Button
        size="icon-sm"
        variant="ghost"
        aria-label={gt("Archive")}
        title={gt("Archive")}
        onClick={() => patch({ archived: true })}
      >
        <ArchiveIcon />
      </Button>
    </li>
  );
}
