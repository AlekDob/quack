import type { QuackNoteMeta } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { buildNotesGraph, settleNotesGraph } from "./notesGraphLayout";

const meta = (
  path: string,
  links: Array<string>,
  agents: QuackNoteMeta["agents"] = "tutti",
): QuackNoteMeta => ({ path, updatedAt: 1, type: null, topics: [], agents, links });

describe("notes graph", () => {
  it("links notes by [[title]], colours by kind and settles without NaN", () => {
    const index = new Map(
      [
        meta("Daily/2026-12-01.md", ["a", "A", "Missing"]),
        meta("Paperi/Qui/a.md", ["Segreto"]),
        meta("Segreto.md", [], "nessuno"),
        meta("Lontano.md", []),
      ].map((note) => [note.path, note]),
    );
    const graph = settleNotesGraph(buildNotesGraph(index));
    const byId = new Map(graph.nodes.map((node) => [node.id, node]));
    expect(graph.links.map(([from, to]) => `${from.id}>${to.id}`)).toEqual([
      "Daily/2026-12-01.md>Paperi/Qui/a.md",
      "Paperi/Qui/a.md>Segreto.md",
    ]);
    expect(byId.get("Daily/2026-12-01.md")?.kind).toBe("daily");
    expect(byId.get("Paperi/Qui/a.md")?.kind).toBe("papero");
    expect(byId.get("Segreto.md")?.kind).toBe("private");
    expect(graph.nodes.every((node) => Number.isFinite(node.x) && Number.isFinite(node.y))).toBe(
      true,
    );
  });
});
