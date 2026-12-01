// Adapted from Alek Notes, src/lib/__tests__/forceLayout.test.ts
import { describe, expect, it } from "vite-plus/test";

import { ALPHA_DECAY, ALPHA_MIN, createSim, nodeRadius, tickSim, type Sim } from "./forceLayout.ts";

function settle(sim: Sim): Sim {
  for (let alpha = 1; alpha > ALPHA_MIN; alpha *= ALPHA_DECAY) tickSim(sim, alpha);
  return sim;
}

const ids = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `n${i}` }));
const pos = (sim: Sim, id: string) => sim.nodes.find((n) => n.id === id)!;
const dist = (sim: Sim, a: string, b: string) =>
  Math.hypot(pos(sim, a).x - pos(sim, b).x, pos(sim, a).y - pos(sim, b).y);

describe("forceLayout", () => {
  const edges = [
    { from: "n0", to: "n1" },
    { from: "n1", to: "n2" },
    { from: "n0", to: "n2" },
    { from: "n3", to: "n4" },
    { from: "n4", to: "n5" },
  ];
  const sim = settle(createSim(ids(12), edges));

  it("produces finite coordinates", () => {
    for (const n of sim.nodes) expect(Number.isFinite(n.x) && Number.isFinite(n.y)).toBe(true);
  });

  it("pulls linked notes closer than unlinked ones", () => {
    expect(dist(sim, "n0", "n1")).toBeLessThan(dist(sim, "n0", "n4"));
    expect(dist(sim, "n3", "n4")).toBeLessThan(dist(sim, "n3", "n10"));
  });

  it("never lets two nodes overlap", () => {
    for (const a of sim.nodes)
      for (const b of sim.nodes)
        if (a !== b)
          expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(
            nodeRadius(a.degree) + nodeRadius(b.degree),
          );
  });

  it("keeps known nodes where they were", () => {
    const again = createSim(ids(3), [], new Map([["n1", { x: 42, y: -7 }]]));
    expect(pos(again, "n1")).toMatchObject({ x: 42, y: -7 });
  });
});
