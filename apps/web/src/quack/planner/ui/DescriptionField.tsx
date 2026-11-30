// Adapted from Up.computer (MIT), packages/tasks-web/src/planner/ui/DescriptionField.tsx
import { useGT } from "gt-react";

import { Textarea } from "~/components/ui/textarea";

/** A task description: plain text (Up uses a markdown editor). */
export function DescriptionField(props: {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly autoFocus?: boolean;
  readonly rows?: number;
}) {
  const gt = useGT();
  return (
    <Textarea
      value={props.value}
      onChange={(event) => props.onChange(event.currentTarget.value)}
      aria-label={gt("Description")}
      placeholder={gt("Description")}
      autoFocus={props.autoFocus}
      rows={props.rows ?? 4}
    />
  );
}
