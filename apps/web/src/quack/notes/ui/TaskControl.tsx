// Quack: a task note's state under its title. A task is a note, so Done / Reopen edit the note's
// own frontmatter: the server re-indexes it for the planner, and the open editor stays the source.
import { useGT } from "gt-react";
import { CircleCheckIcon, RotateCcwIcon } from "lucide-react";

import { Button } from "~/components/ui/button";
import { useProjects } from "~/state/entities";
import { setProp } from "../lib/frontmatter.ts";

const markDone = (body: string) =>
  setProp(setProp(body, "stato", "fatto"), "completato", new Date().toISOString());
const reopen = (body: string) => setProp(setProp(body, "stato", "da fare"), "completato", "");

export function TaskControl({
  props,
  onChange,
}: {
  readonly props: Readonly<Record<string, string>>;
  readonly onChange: (change: (body: string) => string) => void;
}) {
  const gt = useGT();
  const project = useProjects().find((entry) => entry.id === props.progetto);
  const done = props.stato?.trim().toLowerCase() === "fatto";
  return (
    <div
      role="group"
      aria-label={gt("Task", { $context: "a to-do item" })}
      className="mb-3 flex flex-wrap items-center gap-2 text-sm text-muted-foreground"
    >
      <Button size="xs" variant="outline" onClick={() => onChange(done ? reopen : markDone)}>
        {done ? <RotateCcwIcon aria-hidden /> : <CircleCheckIcon aria-hidden />}
        {done ? gt("Reopen", { $context: "a done task" }) : gt("Mark as done")}
      </Button>
      {props.non_prima ? <span>{gt("Not before {date}", { date: props.non_prima })}</span> : null}
      {props.scadenza ? <span>{gt("Due {date}", { date: props.scadenza })}</span> : null}
      {project ? <span>{project.title}</span> : null}
    </div>
  );
}
