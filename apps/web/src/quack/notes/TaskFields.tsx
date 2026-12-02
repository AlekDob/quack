/* oxlint-disable shadcn/no-unknown-classes -- Alek Notes look lives in notes*.css: outliner surfaces, rendered markdown and pseudo-element dots Tailwind cannot express. */
import { useGT, useLocale } from "gt-react";

import { useBlockTask } from "./blockTaskData";
import { shortDay } from "./lib/dates";

/** Under a #task block: its calendar day, due date and status. Empty until the task list arrives. */
export function TaskFields({ id }: { readonly id: string }) {
  const gt = useGT();
  const { task, entry, today, setDay, setDue } = useBlockTask(id);
  const done = task?.status === "Done";
  const late = !done && task?.due != null && task.due < today;
  const status =
    task === null
      ? "–"
      : done
        ? gt({ context: "a task's status" })`done`
        : gt({ context: "a task's status" })`to do`;
  return (
    <div className="task-fields">
      <DateField
        label={gt({ context: "the day a task is planned in the calendar" })`Date`}
        value={entry?.date ?? null}
        onPick={setDay}
      />
      <DateField
        label={gt({ context: "a task's deadline" })`Due`}
        value={task?.due ?? null}
        late={late}
        onPick={setDue}
      />
      <span className="task-field">
        {gt({ context: "a task's status" })`Status`} <b>{status}</b>
      </span>
    </div>
  );
}

/** A chip with the native date picker laid over it; clearing the picker clears the date. */
function DateField(props: {
  readonly label: string;
  readonly value: string | null;
  readonly late?: boolean;
  readonly onPick: (date: string | null) => void;
}) {
  const locale = useLocale();
  return (
    <label className={`task-field${props.late ? " late" : ""}`}>
      {props.label} <b>{props.value === null ? "–" : shortDay(props.value, locale)}</b>
      <input
        type="date"
        value={props.value ?? ""}
        aria-label={props.label}
        onClick={(e) => e.currentTarget.showPicker?.()}
        onChange={(e) => props.onPick(e.target.value || null)}
      />
    </label>
  );
}
