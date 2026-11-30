// Adapted from Up.computer (MIT), packages/tasks-web/src/planner/ui/ProjectChip.tsx
import { useGT } from "gt-react";
import { FolderIcon, InboxIcon } from "lucide-react";

import { ProjectFavicon, type ProjectFaviconProject } from "~/components/ProjectFavicon";
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";

/** A project the planner can put a task in. A task without one is in "No project". */
export interface PlannerProject {
  readonly id: string;
  readonly name: string;
  readonly favicon: ProjectFaviconProject;
}

const NO_PROJECT = "__no-project__";
const MIXED = "__mixed__";

function ProjectIcon(props: { readonly project: PlannerProject | null }) {
  if (props.project === null) return <InboxIcon className="size-4" />;
  return <ProjectFavicon project={props.project.favicon} className="size-4 shrink-0" />;
}

/**
 * The project chip of a row, a window and the select-mode header: the
 * project's icon and name. `value` null is No project; `mixed` is a
 * selection across projects.
 */
export function ProjectChip(props: {
  readonly projects: readonly PlannerProject[];
  readonly value: string | null;
  readonly mixed?: boolean;
  readonly disabled?: boolean;
  readonly onChange: (projectId: string | null) => void;
}) {
  const gt = useGT();
  const selected = props.mixed
    ? null
    : (props.projects.find((project) => project.id === props.value) ?? null);
  const value = props.mixed ? MIXED : (props.value ?? NO_PROJECT);
  const unknown = !props.mixed && selected === null && props.value !== null;
  const noProject = gt("No project");
  const label = props.mixed
    ? gt("Mixed", { $context: "a selection of tasks from several projects" })
    : selected
      ? selected.name
      : unknown
        ? gt("Unknown project")
        : noProject;
  return (
    <Select
      value={value}
      disabled={props.disabled}
      onValueChange={(next) => {
        if (!next || next === MIXED || next === value) return;
        props.onChange(next === NO_PROJECT ? null : next);
      }}
    >
      <SelectTrigger
        size="xs"
        className="w-auto min-w-0 max-w-48"
        aria-label={gt("Project")}
        data-prevent-drag
      >
        <SelectValue>
          <span className="flex min-w-0 items-center gap-1.5">
            {props.mixed || unknown ? (
              <FolderIcon className="size-4" />
            ) : (
              <ProjectIcon project={selected} />
            )}
            <span className="truncate">{label}</span>
          </span>
        </SelectValue>
      </SelectTrigger>
      <SelectPopup>
        {props.mixed ? (
          <SelectItem value={MIXED} disabled>
            {gt("Mixed", { $context: "a selection of tasks from several projects" })}
          </SelectItem>
        ) : null}
        <SelectItem value={NO_PROJECT}>
          <span className="flex min-w-0 items-center gap-2">
            <InboxIcon className="size-4" />
            <span className="truncate">{noProject}</span>
          </span>
        </SelectItem>
        {props.projects.map((project) => (
          <SelectItem key={project.id} value={project.id}>
            <span className="flex min-w-0 items-center gap-2">
              <ProjectIcon project={project} />
              <span className="truncate">{project.name}</span>
            </span>
          </SelectItem>
        ))}
      </SelectPopup>
    </Select>
  );
}
