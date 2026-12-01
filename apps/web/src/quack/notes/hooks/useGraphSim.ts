// Adapted from Alek Notes, src/hooks/useGraphSim.ts
import { useEffect, useRef, useState } from "react";

import {
  ALPHA_DECAY,
  ALPHA_MIN,
  createSim,
  tickSim,
  type Point,
  type Sim,
} from "../lib/forceLayout.ts";

interface Graph {
  readonly nodes: ReadonlyArray<{ readonly id: string }>;
  readonly edges: ReadonlyArray<{ readonly from: string; readonly to: string }>;
}

export interface FrameNode extends Point {
  readonly id: string;
  readonly degree: number;
}

/** What one frame draws: a copy of the positions, so React sees every frame as new data. */
export interface GraphFrame {
  readonly nodes: readonly FrameNode[];
  readonly links: ReadonlyArray<readonly [FrameNode, FrameNode]>;
}

function snapshot(sim: Sim): GraphFrame {
  const copies = new Map(
    sim.nodes.map((node) => [node, { id: node.id, x: node.x, y: node.y, degree: node.degree }]),
  );
  return {
    nodes: [...copies.values()],
    links: sim.links.map(([a, b]) => [copies.get(a)!, copies.get(b)!] as const),
  };
}

const positionsOf = (sim: Sim) =>
  new Map(sim.nodes.map((node) => [node.id, { x: node.x, y: node.y }]));

/**
 * Runs the force simulation one frame at a time until the graph calms down, then stops: no frame
 * is drawn while nothing moves. A vault refresh restarts from the previous positions with little
 * energy, so the graph does not reshuffle.
 */
export function useGraphSim(graph: Graph) {
  const [frame, setFrame] = useState<GraphFrame | null>(null);
  const sim = useRef<Sim | null>(null);
  const alpha = useRef(0);
  const raf = useRef(0);

  const run = () => {
    if (raf.current) return;
    const step = () => {
      const current = sim.current;
      if (current === null) return void (raf.current = 0);
      tickSim(current, alpha.current);
      alpha.current *= ALPHA_DECAY;
      setFrame(snapshot(current));
      raf.current = alpha.current > ALPHA_MIN ? requestAnimationFrame(step) : 0;
    };
    raf.current = requestAnimationFrame(step);
  };
  const runRef = useRef(run);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the animation frame loop calls the latest run
  useEffect(() => {
    runRef.current = run;
  });

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- rebuilds the simulation for a new graph and drives it with animation frames until it cools down
  useEffect(() => {
    const prev = sim.current === null ? undefined : positionsOf(sim.current);
    sim.current = createSim(graph.nodes, graph.edges, prev);
    alpha.current = prev === undefined ? 1 : 0.1;
    runRef.current();
    return () => {
      cancelAnimationFrame(raf.current);
      raf.current = 0;
    };
  }, [graph]);

  return {
    frame,
    /** Pins a node while it is dragged (null releases it) and wakes the graph so neighbours follow. */
    pin: (id: string, point: Point | null) => {
      const node = sim.current?.nodes.find((item) => item.id === id);
      if (!node) return;
      node.fx = point?.x;
      node.fy = point?.y;
      if (point === null) return;
      alpha.current = Math.max(alpha.current, 0.3);
      run();
    },
  };
}
