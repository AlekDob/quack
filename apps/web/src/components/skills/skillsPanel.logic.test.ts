import type { ServerProviderSkill } from "@t3tools/contracts/server";
import { describe, expect, it } from "vite-plus/test";

import { groupSkills, skillGroup, stripSkillFrontmatter } from "./skillsPanel.logic";

const skill = (
  overrides: Partial<ServerProviderSkill> & { name: string },
): ServerProviderSkill => ({
  path: `/home/me/.claude/skills/${overrides.name}/SKILL.md`,
  enabled: true,
  ...overrides,
});

const ROOT = "/work/app";
const skills = [
  skill({ name: "zeta", scope: "user", description: "Deploys the site" }),
  skill({ name: "alpha", scope: "user" }),
  skill({ name: "lint", scope: "project", description: "Runs lint" }),
  skill({ name: "docs", path: `${ROOT}/.claude/skills/docs/SKILL.md` }),
  skill({ name: "codex", scope: "repo", displayName: "Codex Helper" }),
];

const names = (sections: ReturnType<typeof groupSkills>) =>
  sections.map((section) => [section.group, section.skills.map((entry) => entry.name)]);

describe("skillGroup", () => {
  it("treats project scopes and skills inside the workspace as project skills", () => {
    expect(skillGroup(skills[2]!, ROOT)).toBe("project");
    expect(skillGroup(skills[3]!, ROOT)).toBe("project");
    expect(skillGroup(skills[4]!, undefined)).toBe("project");
    expect(skillGroup(skills[0]!, ROOT)).toBe("global");
    expect(skillGroup(skill({ name: "x", path: "/work/application/SKILL.md" }), ROOT)).toBe(
      "global",
    );
  });
});

describe("groupSkills", () => {
  it("puts project skills first and sorts each section by display name", () => {
    expect(names(groupSkills(skills, { query: "", filter: "all", workspaceRoot: ROOT }))).toEqual([
      ["project", ["codex", "docs", "lint"]],
      ["global", ["alpha", "zeta"]],
    ]);
  });

  it("filters by group and searches name, display name and description", () => {
    expect(
      names(groupSkills(skills, { query: "", filter: "global", workspaceRoot: ROOT })),
    ).toEqual([["global", ["alpha", "zeta"]]]);
    expect(
      names(groupSkills(skills, { query: "DEPLOY", filter: "all", workspaceRoot: ROOT })),
    ).toEqual([["global", ["zeta"]]]);
    expect(
      names(groupSkills(skills, { query: "helper", filter: "all", workspaceRoot: ROOT })),
    ).toEqual([["project", ["codex"]]]);
    expect(groupSkills(skills, { query: "nothing", filter: "all", workspaceRoot: ROOT })).toEqual(
      [],
    );
  });
});

describe("stripSkillFrontmatter", () => {
  it("drops a leading frontmatter block only", () => {
    expect(stripSkillFrontmatter("---\nname: x\n---\n\n# Title\n")).toBe("# Title\n");
    expect(stripSkillFrontmatter("# Title\n---\n")).toBe("# Title\n---\n");
  });
});
