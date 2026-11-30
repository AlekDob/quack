// Adapted from Up.computer (MIT), packages/tasks-web/src/planner/ui/KindSwitch.tsx
import { useGT } from "gt-react";
import { ListTodoIcon, RepeatIcon } from "lucide-react";

import { ToggleGroup, ToggleGroupItem } from "~/components/ui/toggle-group";
import type { PlannerKind } from "../data/preferences.ts";
import { HeaderSwitchLabel } from "./HeaderSwitchLabel.tsx";

const kindOf = (value: unknown) => (value === "task" || value === "routine" ? value : null);

/** Tasks / Routines: what the planner lists. */
export function KindSwitch(props: {
  readonly value: PlannerKind;
  readonly onChange: (kind: PlannerKind) => void;
}) {
  const gt = useGT();
  const labels: Record<PlannerKind, string> = {
    task: gt("Tasks", { $context: "Quack: the person's to-do list" }),
    routine: gt("Routines", { $context: "Quack: the person's repeating to-dos" }),
  };
  return (
    <ToggleGroup
      aria-label={gt("Tasks or routines")}
      value={[props.value]}
      onValueChange={(value) => {
        const next = kindOf(value[0]);
        if (next) props.onChange(next);
      }}
    >
      <ToggleGroupItem value="task" aria-label={labels.task}>
        <HeaderSwitchLabel icon={ListTodoIcon} label={labels.task} />
      </ToggleGroupItem>
      <ToggleGroupItem value="routine" aria-label={labels.routine}>
        <HeaderSwitchLabel icon={RepeatIcon} label={labels.routine} />
      </ToggleGroupItem>
    </ToggleGroup>
  );
}
