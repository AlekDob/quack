import { useGT, useLocale } from "gt-react";

import { useBlockTask } from "../data/blockTaskData.ts";
import { shortDay } from "../lib/dates.ts";

/** Under a #task block: its calendar day, due date and status. Empty until the task list arrives. */
export function TaskFields({ id }: { readonly id: string }) {
  const gt = useGT();
  const { task, entry, today, setDay, setDue } = useBlockTask(id);
  const done = task?.status === "Done";
  const late = !done && task?.due != null && task.due < today;
  return (
    <div data-n="task-fields">
      <DateField
        label={gt("Date", { $context: "the day a task is planned in the calendar" })}
        value={entry?.date ?? null}
        onPick={setDay}
      />
      <DateField
        label={gt("Due", { $context: "a task's deadline" })}
        value={task?.due ?? null}
        late={late}
        onPick={setDue}
      />
      <span data-n="task-field">
        {gt("Status", { $context: "a task's status" })}{" "}
        <b>
          {task === null
            ? "–"
            : done
              ? gt("done", { $context: "task status" })
              : gt("to do", { $context: "task status" })}
        </b>
      </span>
    </div>
  );
}

/** A chip with a native date picker laid over it; clearing the picker clears the date. */
function DateField(props: {
  readonly label: string;
  readonly value: string | null;
  readonly late?: boolean;
  readonly onPick: (date: string | null) => void;
}) {
  const locale = useLocale();
  return (
    <label data-n={`task-field${props.late ? " late" : ""}`}>
      {props.label} <b>{props.value === null ? "–" : shortDay(props.value, locale)}</b>
      <input
        type="date"
        value={props.value ?? ""}
        aria-label={props.label}
        onClick={(event) => event.currentTarget.showPicker()}
        onChange={(event) => props.onPick(event.target.value || null)}
      />
    </label>
  );
}
