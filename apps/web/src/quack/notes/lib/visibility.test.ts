import { PaperoId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import {
  graphGroup,
  isPaperoMemory,
  noteOwner,
  readersForMode,
  readersMode,
  toggleReader,
  visibilityOf,
} from "./visibility.ts";

const qui = { id: PaperoId.make("p1"), name: "Qui" };
const quo = { id: PaperoId.make("p2"), name: "Quo" };
const paperi = [qui, quo];

describe("readers", () => {
  it("maps `agenti` to the control's mode and back", () => {
    expect(readersMode("tutti")).toBe("all");
    expect(readersMode("nessuno")).toBe("none");
    expect(readersMode(["p1"])).toBe("some");
    expect(readersForMode("all", ["p1"])).toBe("tutti");
    expect(readersForMode("some", ["p1"])).toEqual(["p1"]);
    // Choosing "some" never leaves the note open to every agent.
    expect(readersForMode("some", "tutti")).toBe("nessuno");
  });

  it("toggles one Papero; the last one out closes the note", () => {
    expect(toggleReader("nessuno", "p1")).toEqual(["p1"]);
    expect(toggleReader(["p1"], "p2")).toEqual(["p1", "p2"]);
    expect(toggleReader(["p1"], "p1")).toBe("nessuno");
  });

  it("names who reads a note, falling back to the id", () => {
    expect(visibilityOf("tutti", paperi)).toEqual({ kind: "all" });
    expect(visibilityOf("nessuno", paperi)).toEqual({ kind: "none" });
    expect(visibilityOf(["p2", "gone"], paperi)).toEqual({
      kind: "paperi",
      names: ["Quo", "gone"],
    });
  });
});

describe("ownership", () => {
  it("a Papero's folder is its memory", () => {
    expect(noteOwner("Paperi/Qui/idee.md", paperi)).toBe(qui);
    expect(noteOwner("Progetti/x.md", paperi)).toBeNull();
    expect(isPaperoMemory({ path: "Paperi/Qui/idee.md", agents: "tutti" }, qui)).toBe(true);
    expect(isPaperoMemory({ path: "x.md", agents: ["p2"] }, quo)).toBe(true);
    expect(isPaperoMemory({ path: "x.md", agents: "tutti" }, quo)).toBe(false);
  });

  it("groups graph nodes: journal, Papero memory, private, normal", () => {
    expect(graphGroup({ path: "Daily/2026-12-01.md", agents: "tutti" }, paperi)).toEqual({
      kind: "journal",
    });
    expect(graphGroup({ path: "Paperi/Quo/a.md", agents: "nessuno" }, paperi)).toEqual({
      kind: "papero",
      papero: quo,
    });
    expect(graphGroup({ path: "a.md", agents: "nessuno" }, paperi)).toEqual({ kind: "private" });
    expect(graphGroup({ path: "a.md", agents: ["p1"] }, paperi)).toEqual({
      kind: "papero",
      papero: qui,
    });
    expect(graphGroup({ path: "a.md", agents: "tutti" }, paperi)).toEqual({ kind: "note" });
  });
});
