import type { EnvironmentId, ScopedThreadRef, ServerProviderSkill } from "@t3tools/contracts";
import { useState } from "react";

import { SkillDetail } from "./SkillDetail";
import { SkillsList } from "./SkillsList";
import type { SkillFilter } from "./skillsPanel.logic";

/** The Skills tab: every skill the thread's provider reports, with a detail view per skill. */
export function SkillsPanel(props: {
  readonly skills: ReadonlyArray<ServerProviderSkill> | null;
  readonly environmentId: EnvironmentId;
  readonly threadRef: ScopedThreadRef;
  readonly workspaceRoot: string | undefined;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<SkillFilter>("all");
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  // A skill that disappears after a provider refresh drops back to the list.
  const selected = props.skills?.find((skill) => skill.path === selectedPath) ?? null;

  if (selected) {
    return (
      <SkillDetail
        skill={selected}
        environmentId={props.environmentId}
        threadRef={props.threadRef}
        workspaceRoot={props.workspaceRoot}
        onBack={() => setSelectedPath(null)}
      />
    );
  }
  return (
    <SkillsList
      skills={props.skills}
      workspaceRoot={props.workspaceRoot}
      query={query}
      filter={filter}
      onQueryChange={setQuery}
      onFilterChange={setFilter}
      onSelect={(skill) => setSelectedPath(skill.path)}
    />
  );
}
