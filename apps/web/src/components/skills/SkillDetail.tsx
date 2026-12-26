import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import type { ServerProviderSkill } from "@t3tools/contracts/server";
import { formatProviderSkillDisplayName } from "@t3tools/shared/inlineSkills";
import { T, useGT } from "gt-react";
import { ChevronLeft } from "lucide-react";

import ChatMarkdown from "../ChatMarkdown";
import { useProjectFileQuery } from "../files/projectFilesQueryState";
import { Button } from "../ui/button";
import { Skeleton } from "../ui/skeleton";
import { SkillIcon, SkillPills } from "./SkillRow";
import { skillDirectory, skillGroup, stripSkillFrontmatter } from "./skillsPanel.logic";

export function SkillDetail(props: {
  readonly skill: ServerProviderSkill;
  readonly environmentId: EnvironmentId;
  readonly threadRef: ScopedThreadRef;
  readonly workspaceRoot: string | undefined;
  readonly onBack: () => void;
}) {
  const gt = useGT();
  const { skill } = props;
  const title = formatProviderSkillDisplayName(skill);
  return (
    <div
      className="flex h-full min-h-0 flex-col"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || event.defaultPrevented) return;
        event.stopPropagation();
        props.onBack();
      }}
    >
      <header className="flex items-center gap-1.5 border-b border-border/60 px-1.5 py-1.5">
        <Button
          ref={(node: HTMLButtonElement | null) => node?.focus({ preventScroll: true })}
          variant="ghost"
          size="icon-xs"
          aria-label={gt`Back to skills`}
          onClick={props.onBack}
        >
          <ChevronLeft />
        </Button>
        <SkillIcon group={skillGroup(skill, props.workspaceRoot)} className="size-6" />
        <h2 className="min-w-0 flex-1 truncate text-sm font-medium">{title}</h2>
        <SkillPills skill={skill} />
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <dl className="flex flex-col gap-2 border-b border-border/60 p-3 text-xs">
          <SkillField label={gt`Name`} value={skill.name} mono />
          {skill.displayName ? <SkillField label={gt`Display name`} value={title} /> : null}
          <SkillField label={gt`Path`} value={skill.path} mono />
          {skill.description ? (
            <SkillField label={gt`Description`} value={skill.description} />
          ) : null}
        </dl>
        <SkillInstructions {...props} />
      </div>
    </div>
  );
}

function SkillField(props: {
  readonly label: string;
  readonly value: string;
  readonly mono?: boolean;
}) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-muted-foreground">{props.label}</dt>
      <dd className={props.mono ? "font-mono break-all" : "whitespace-pre-wrap"}>{props.value}</dd>
    </div>
  );
}

/** Reads SKILL.md through the files RPC, which accepts absolute host paths read-only. */
function SkillInstructions(props: {
  readonly skill: ServerProviderSkill;
  readonly environmentId: EnvironmentId;
  readonly threadRef: ScopedThreadRef;
  readonly workspaceRoot: string | undefined;
}) {
  const gt = useGT();
  const directory = skillDirectory(props.skill.path);
  const file = useProjectFileQuery(
    props.environmentId,
    props.workspaceRoot ?? directory,
    props.skill.path,
  );
  if (file.error) return <p className="p-3 text-xs text-destructive-foreground">{file.error}</p>;
  if (!file.data) {
    return (
      <div
        role="status"
        aria-label={gt`Loading skill instructions`}
        className="flex flex-col gap-2 p-3"
      >
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-3 w-full" />
        <Skeleton className="h-3 w-5/6" />
        <Skeleton className="h-3 w-2/3" />
      </div>
    );
  }
  return (
    <div className="p-3">
      <ChatMarkdown
        text={stripSkillFrontmatter(file.data.contents)}
        cwd={directory}
        threadRef={props.threadRef}
        environmentId={props.environmentId}
      />
      {file.data.truncated ? (
        <p className="mt-2 text-xs text-muted-foreground">
          <T>This file is too large to show in full.</T>
        </p>
      ) : null}
    </div>
  );
}
