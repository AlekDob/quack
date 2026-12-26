import type { ServerProviderSkill } from "@t3tools/contracts/server";
import { formatProviderSkillDisplayName } from "@t3tools/shared/inlineSkills";

export type SkillGroup = "project" | "global";
export type SkillFilter = "all" | SkillGroup;

export interface SkillSection {
  readonly group: SkillGroup;
  readonly skills: ReadonlyArray<ServerProviderSkill>;
}

// Claude and Antigravity say "project"; Codex says "repo".
const PROJECT_SCOPES = new Set(["project", "repo"]);
const GROUP_ORDER: ReadonlyArray<SkillGroup> = ["project", "global"];

const normalizePath = (value: string) => value.replaceAll("\\", "/").replace(/\/+$/, "");

export function skillGroup(skill: ServerProviderSkill, workspaceRoot: string | undefined) {
  if (skill.scope && PROJECT_SCOPES.has(skill.scope)) return "project";
  if (!workspaceRoot) return "global";
  const root = `${normalizePath(workspaceRoot)}/`;
  return normalizePath(skill.path).startsWith(root) ? "project" : "global";
}

function matchesSkillQuery(skill: ServerProviderSkill, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (needle.length === 0) return true;
  return [skill.name, skill.displayName, skill.description, skill.shortDescription].some((field) =>
    field?.toLowerCase().includes(needle),
  );
}

/** Project skills first, then global ones; each section sorted by display name. */
export function groupSkills(
  skills: ReadonlyArray<ServerProviderSkill>,
  options: { query: string; filter: SkillFilter; workspaceRoot: string | undefined },
): ReadonlyArray<SkillSection> {
  const matching = skills.filter((skill) => matchesSkillQuery(skill, options.query));
  return GROUP_ORDER.filter((group) => options.filter === "all" || options.filter === group)
    .map((group) => ({
      group,
      skills: matching
        .filter((skill) => skillGroup(skill, options.workspaceRoot) === group)
        .toSorted((left, right) =>
          formatProviderSkillDisplayName(left).localeCompare(formatProviderSkillDisplayName(right)),
        ),
    }))
    .filter((section) => section.skills.length > 0);
}

/** Drops a leading YAML frontmatter block; the detail header already shows its fields. */
export function stripSkillFrontmatter(contents: string): string {
  const match = /^---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/.exec(contents);
  return match ? contents.slice(match[0].length).trimStart() : contents;
}

export function skillDirectory(path: string): string {
  const index = Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\"));
  return index > 0 ? path.slice(0, index) : path;
}
