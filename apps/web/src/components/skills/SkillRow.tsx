import type { ServerProviderSkill } from "@t3tools/contracts/server";
import { formatProviderSkillDisplayName } from "@t3tools/shared/inlineSkills";
import { T } from "gt-react";
import { FolderGit2, Globe } from "lucide-react";

import { cn } from "~/lib/utils";
import { Badge } from "../ui/badge";
import type { SkillGroup } from "./skillsPanel.logic";

/** Shared by rows and their loading skeleton so data arrives without a layout jump. */
export const SKILL_ROW_HEIGHT_CLASS = "h-12";

const SKILL_GROUP_ICON = {
  project: { Icon: FolderGit2, tone: "bg-info/12 text-info-foreground" },
  global: { Icon: Globe, tone: "bg-violet-500/12 text-violet-600 dark:text-violet-300" },
} as const;

/** Tile colored by group; it moves only on hover of a parent `group`, never continuously. */
export function SkillIcon(props: { readonly group: SkillGroup; readonly className?: string }) {
  const { Icon, tone } = SKILL_GROUP_ICON[props.group];
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-7 shrink-0 items-center justify-center rounded-md",
        tone,
        props.className,
      )}
    >
      <Icon className="size-4 transition-transform duration-200 ease-out group-hover:-rotate-8 group-hover:scale-115 group-data-highlighted:scale-115 motion-reduce:transition-none" />
    </span>
  );
}

export function SkillPills(props: { readonly skill: ServerProviderSkill }) {
  return (
    <>
      {props.skill.enabled ? null : (
        <Badge variant="warning" size="sm">
          <T>Disabled</T>
        </Badge>
      )}
      {props.skill.scope ? (
        <Badge variant="outline" size="sm">
          {props.skill.scope}
        </Badge>
      ) : null}
    </>
  );
}

export function SkillRow(props: {
  readonly skill: ServerProviderSkill;
  readonly group: SkillGroup;
  readonly highlighted: boolean;
  readonly onSelect: () => void;
}) {
  const { skill } = props;
  const description = skill.shortDescription ?? skill.description;
  return (
    <button
      type="button"
      ref={props.highlighted ? (node) => node?.scrollIntoView({ block: "nearest" }) : undefined}
      data-highlighted={props.highlighted || undefined}
      onClick={props.onSelect}
      className={cn(
        "group flex w-full min-w-0 items-center gap-3 rounded-md px-2 text-left hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring data-highlighted:bg-accent/60",
        SKILL_ROW_HEIGHT_CLASS,
        !skill.enabled && "opacity-60",
      )}
    >
      <SkillIcon group={props.group} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-mono text-sm font-medium text-foreground">
          {formatProviderSkillDisplayName(skill)}
        </span>
        {description ? (
          <span className="truncate text-xs text-muted-foreground">{description}</span>
        ) : null}
      </span>
      <span className="flex shrink-0 items-center gap-1">
        <SkillPills skill={skill} />
      </span>
    </button>
  );
}
