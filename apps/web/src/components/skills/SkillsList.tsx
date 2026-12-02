import type { ServerProviderSkill } from "@t3tools/contracts";
import { T, useGT } from "gt-react";
import { SearchIcon } from "lucide-react";
import { type KeyboardEvent, type ReactNode, useState } from "react";

import { InputGroup, InputGroupAddon, InputGroupInput } from "../ui/input-group";
import { Skeleton } from "../ui/skeleton";
import { Toggle, ToggleGroup } from "../ui/toggle-group";
import { SKILL_ROW_HEIGHT_CLASS, SkillIcon, SkillRow } from "./SkillRow";
import { groupSkills, type SkillFilter, type SkillGroup } from "./skillsPanel.logic";

const SKELETON_ROWS = 6;

export function SkillsList(props: {
  readonly skills: ReadonlyArray<ServerProviderSkill> | null;
  readonly workspaceRoot: string | undefined;
  readonly query: string;
  readonly filter: SkillFilter;
  readonly onQueryChange: (query: string) => void;
  readonly onFilterChange: (filter: SkillFilter) => void;
  readonly onSelect: (skill: ServerProviderSkill) => void;
}) {
  const sections = groupSkills(props.skills ?? [], props);
  const visible = sections.flatMap((section) => section.skills);
  const [highlight, setHighlight] = useState(0);
  const active = Math.min(highlight, visible.length - 1);

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setHighlight(Math.max(0, Math.min(visible.length - 1, active + step)));
    } else if (event.key === "Enter" && visible[active]) {
      event.preventDefault();
      props.onSelect(visible[active]);
    } else if (event.key === "Escape" && props.query) {
      event.stopPropagation();
      props.onQueryChange("");
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <SkillsToolbar {...props} onKeyDown={onKeyDown} onType={() => setHighlight(0)} />
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1.5">
        {props.skills === null ? (
          <SkillRowsSkeleton />
        ) : sections.length === 0 ? (
          <SkillsEmptyState hasSkills={props.skills.length > 0} />
        ) : (
          sections.map((section) => (
            <SkillSectionView
              key={section.group}
              group={section.group}
              count={section.skills.length}
            >
              {section.skills.map((skill) => (
                <SkillRow
                  key={skill.path}
                  skill={skill}
                  group={section.group}
                  highlighted={visible[active] === skill}
                  onSelect={() => props.onSelect(skill)}
                />
              ))}
            </SkillSectionView>
          ))
        )}
      </div>
    </div>
  );
}

function SkillsToolbar(props: {
  readonly query: string;
  readonly filter: SkillFilter;
  readonly onQueryChange: (query: string) => void;
  readonly onFilterChange: (filter: SkillFilter) => void;
  readonly onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
  readonly onType: () => void;
}) {
  const gt = useGT();
  return (
    <div className="flex flex-col gap-2 border-b border-border/60 p-2">
      <InputGroup className="min-w-0">
        <InputGroupAddon>
          <SearchIcon aria-hidden />
        </InputGroupAddon>
        <InputGroupInput
          ref={(node) => node?.focus({ preventScroll: true })}
          type="text"
          role="searchbox"
          value={props.query}
          onChange={(event) => {
            props.onType();
            props.onQueryChange(event.currentTarget.value);
          }}
          onKeyDown={props.onKeyDown}
          placeholder={gt("Search skills")}
          aria-label={gt("Search skills")}
        />
      </InputGroup>
      <ToggleGroup
        aria-label={gt("Skill source")}
        value={[props.filter]}
        onValueChange={(next) => {
          const value = next[0];
          if (value === "all" || value === "project" || value === "global") {
            props.onFilterChange(value);
          }
        }}
      >
        <Toggle value="all">
          <T>All</T>
        </Toggle>
        <Toggle value="project">
          <T>Project</T>
        </Toggle>
        <Toggle value="global">
          <T>Global</T>
        </Toggle>
      </ToggleGroup>
    </div>
  );
}

function SkillSectionView(props: {
  readonly group: SkillGroup;
  readonly count: number;
  readonly children: ReactNode;
}) {
  const gt = useGT();
  const label = props.group === "project" ? gt("Project") : gt("Global");
  return (
    <section aria-label={label} className="flex flex-col not-first:mt-2">
      <h2 className="flex items-center gap-1.5 px-2 py-1 text-xs font-medium text-muted-foreground">
        <SkillIcon group={props.group} className="size-4 rounded-sm [&>svg]:size-3" />
        {label}
        <span className="tabular-nums text-muted-foreground/70">{props.count}</span>
      </h2>
      {props.children}
    </section>
  );
}

function SkillRowsSkeleton() {
  const gt = useGT();
  return (
    <div role="status" aria-label={gt("Loading skills")} className="flex flex-col gap-0.5">
      {Array.from({ length: SKELETON_ROWS }, (_, index) => (
        <div key={index} className={`flex items-center gap-3 px-2 ${SKILL_ROW_HEIGHT_CLASS}`}>
          <Skeleton className="size-7 shrink-0" />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <Skeleton className="h-3 w-32" />
            <Skeleton className="h-2.5 w-56 max-w-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

function SkillsEmptyState(props: { readonly hasSkills: boolean }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-1 p-6 text-center">
      <p className="text-sm font-medium">
        {props.hasSkills ? <T>No matching skills</T> : <T>No skills available</T>}
      </p>
      <p className="max-w-60 text-xs text-muted-foreground">
        {props.hasSkills ? (
          <T>Try another search or source.</T>
        ) : (
          <T>This thread's agent has not reported any skills.</T>
        )}
      </p>
    </div>
  );
}
