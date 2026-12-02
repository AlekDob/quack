// A task note's state under its title. A task is a note, so Done and Reopen edit the note's own
// frontmatter: the server updates the planner from it, and the open editor stays the source.
import { useGT } from "gt-react";
import { CircleCheckIcon, RotateCcwIcon } from "lucide-react";

import { Button } from "~/components/ui/button";
import { useProjects } from "~/state/entities";
import { readProps, setProp } from "./lib/frontmatter";

const isTaskNote = (props: Readonly<Record<string, string>>) =>
  ["task", "routine"].includes((props.tipo ?? "").replace(/^#/, "").toLowerCase());
const markDone = (body: string) =>
  setProp(setProp(body, "stato", "fatto"), "completato", new Date().toISOString());
const reopen = (body: string) => setProp(setProp(body, "stato", "da fare"), "completato", "");

export function TaskControl(props: {
  readonly body: string;
  readonly onChange: (body: string) => void;
}) {
  const gt = useGT();
  const fields = readProps(props.body);
  const project = useProjects().find((entry) => entry.id === fields.progetto);
  if (!isTaskNote(fields)) return null;
  const done = fields.stato?.trim().toLowerCase() === "fatto";
  return (
    <div
      role="group"
      aria-label={gt({ context: "a to-do item" })`Task`}
      className="mb-3 flex flex-wrap items-center gap-2 text-sm text-muted-foreground"
    >
      <Button
        size="xs"
        variant="outline"
        onClick={() => props.onChange((done ? reopen : markDone)(props.body))}
      >
        {done ? <RotateCcwIcon aria-hidden /> : <CircleCheckIcon aria-hidden />}
        {done ? gt({ context: "a done task" })`Reopen` : gt`Mark as done`}
      </Button>
      {fields.non_prima ? <span>{gt`Not before ${{ date: fields.non_prima }}`}</span> : null}
      {fields.scadenza ? <span>{gt`Due ${{ date: fields.scadenza }}`}</span> : null}
      {project ? <span>{project.title}</span> : null}
    </div>
  );
}
