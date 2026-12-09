import { describe, expect, it } from "vite-plus/test";

import {
  acceptProjectStatusReply,
  isProjectStatusNote,
  projectStatusTemplate,
  readProjectStatus,
} from "./projectStatus.ts";

const NOTE = projectStatusTemplate("p-1", "2026-12-01");
const reply = (salute: string, project = "p-1") =>
  `---\ntipo: progetto\nprogetto: ${project}\nsalute: ${salute}\naggiornato: 2026-12-01\n---\n\nLogin done.\n\n## Prossimi passi\n- deploy`;

describe("projectStatus", () => {
  it("reads health, date and the first paragraph of a status note", () => {
    expect(readProjectStatus(reply("A rischio"))).toEqual({
      health: "a rischio",
      updated: "2026-12-01",
      summary: "Login done.",
      nextSteps: ["deploy"],
      auto: true,
    });
    expect(readProjectStatus("---\nsalute: boh\nauto: no\n---\n## Only a heading")).toMatchObject({
      health: null,
      summary: "",
      auto: false,
    });
  });

  it("finds a project's status note by type and project id", () => {
    expect(isProjectStatusNote({ type: "Progetto", project: "p-1" }, "p-1")).toBe(true);
    expect(isProjectStatusNote({ type: "task", project: "p-1" }, "p-1")).toBe(false);
    expect(isProjectStatusNote({ type: "progetto", project: "p-2" }, "p-1")).toBe(false);
  });

  it("accepts a valid reply and stamps today's date", () => {
    expect(acceptProjectStatusReply(NOTE, reply("in ritardo"), "p-1", "2026-12-09")).toBe(
      `${reply("in ritardo").replace("aggiornato: 2026-12-01", "aggiornato: 2026-12-09")}\n`,
    );
    expect(
      acceptProjectStatusReply(NOTE, `\`\`\`markdown\n${reply("in linea")}\n\`\`\``, "p-1", "d"),
    ).toContain("salute: in linea");
  });

  it("drops no-change, unchanged, broken and foreign replies", () => {
    expect(acceptProjectStatusReply(NOTE, "NO_CHANGE", "p-1", "d")).toBeNull();
    expect(acceptProjectStatusReply(NOTE, NOTE, "p-1", "2026-12-09")).toBeNull();
    expect(acceptProjectStatusReply(NOTE, reply("great"), "p-1", "d")).toBeNull();
    expect(acceptProjectStatusReply(NOTE, reply("in linea", "p-2"), "p-1", "d")).toBeNull();
    expect(acceptProjectStatusReply(NOTE, "Sure! Here is the note", "p-1", "d")).toBeNull();
  });
});
