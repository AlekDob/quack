// Adapted from Alek Notes, src/lib/forceLayout.ts
// Force layout like Obsidian's Graph View: nodes repel, links pull like springs, a light gravity
// keeps everything centred. Linked notes cluster on their own.
// ponytail: O(n²) repulsion, smooth up to ~1500 notes; past that use Barnes-Hut (d3-force).

export interface SimNode {
  readonly id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  degree: number;
  /** Pinned position while the node is dragged. */
  fx?: number | undefined;
  fy?: number | undefined;
}

export interface Sim {
  readonly nodes: SimNode[];
  readonly links: [SimNode, SimNode][];
}

export interface Point {
  readonly x: number;
  readonly y: number;
}

const LINK_LENGTH = 60;
const LINK_STRENGTH = 0.3;
const REPULSION = 400;
const GRAVITY = 0.07;
const VELOCITY_KEEP = 0.6;
const GAP = 6;

export const ALPHA_DECAY = 0.977;
export const ALPHA_MIN = 0.001;

/** More links = bigger node, like Obsidian. */
export const nodeRadius = (degree: number) => 4 + Math.sqrt(degree) * 2;

/** Deterministic phyllotaxis seed (same idea as d3-force): stable tests, no random. */
function seedPoint(i: number): Point {
  const r = 10 * Math.sqrt(i + 0.5);
  const a = i * Math.PI * (3 - Math.sqrt(5));
  return { x: r * Math.cos(a), y: r * Math.sin(a) };
}

/** `prev` keeps known nodes where they were, so a vault refresh does not reshuffle the graph. */
export function createSim(
  nodes: ReadonlyArray<{ readonly id: string }>,
  edges: ReadonlyArray<{ readonly from: string; readonly to: string }>,
  prev?: ReadonlyMap<string, Point>,
): Sim {
  const simNodes: SimNode[] = nodes.map((node, i) => ({
    id: node.id,
    ...(prev?.get(node.id) ?? seedPoint(i)),
    vx: 0,
    vy: 0,
    degree: 0,
  }));
  const byId = new Map(simNodes.map((node) => [node.id, node]));
  const links: [SimNode, SimNode][] = [];
  for (const edge of edges) {
    const a = byId.get(edge.from);
    const b = byId.get(edge.to);
    if (!a || !b || a === b) continue;
    a.degree++;
    b.degree++;
    links.push([a, b]);
  }
  return { nodes: simNodes, links };
}

/** Repulsion (scaled by alpha) plus a hard push when two circles would touch. */
function pushApart(a: SimNode, b: SimNode, alpha: number) {
  let dx = b.x - a.x;
  const dy = b.y - a.y;
  // Coincident nodes: a fixed nudge instead of dividing by zero.
  if (dx === 0 && dy === 0) dx = 0.5;
  const d2 = dx * dx + dy * dy;
  const d = Math.sqrt(d2);
  const force = (REPULSION * alpha) / d2;
  const min = nodeRadius(a.degree) + nodeRadius(b.degree) + GAP;
  const overlap = d < min ? (min - d) / d / 2 : 0;
  a.vx -= dx * (force + overlap);
  a.vy -= dy * (force + overlap);
  b.vx += dx * (force + overlap);
  b.vy += dy * (force + overlap);
}

function pullLinks(sim: Sim, alpha: number) {
  for (const [a, b] of sim.links) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d = Math.hypot(dx, dy) || 1;
    const force = ((d - LINK_LENGTH) / d) * LINK_STRENGTH * alpha;
    a.vx += dx * force;
    a.vy += dy * force;
    b.vx -= dx * force;
    b.vy -= dy * force;
  }
}

function move(node: SimNode, alpha: number) {
  if (node.fx !== undefined && node.fy !== undefined) {
    node.x = node.fx;
    node.y = node.fy;
    node.vx = node.vy = 0;
    return;
  }
  node.vx = (node.vx - node.x * GRAVITY * alpha) * VELOCITY_KEEP;
  node.vy = (node.vy - node.y * GRAVITY * alpha) * VELOCITY_KEEP;
  node.x += node.vx;
  node.y += node.vy;
}

/** One simulation step; alpha (1 → 0) is the "temperature" that calms the graph down. */
export function tickSim(sim: Sim, alpha: number) {
  const nodes = sim.nodes;
  for (let i = 0; i < nodes.length; i++)
    for (let j = i + 1; j < nodes.length; j++) pushApart(nodes[i]!, nodes[j]!, alpha);
  pullLinks(sim, alpha);
  for (const node of nodes) move(node, alpha);
}
