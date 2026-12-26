// Ported from Alek Notes (src/lib/forceLayout.ts), Obsidian's graph view: nodes push apart, links
// pull like springs, light gravity keeps all in the centre, so linked notes cluster on their own.
// ponytail: O(n²) repulsion, smooth up to ~1500 notes; past that use Barnes-Hut (d3-force).
import { noteLinks } from "@t3tools/contracts/quack/notes";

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

export interface GraphEdge {
  readonly from: string;
  readonly to: string;
}

const LINK_LENGTH = 60;
const LINK_STRENGTH = 0.3;
const REPULSION = 400;
const GRAVITY = 0.07;
const VELOCITY_KEEP = 0.6;
const GAP = 6;

export const ALPHA_DECAY = 0.977;
export const ALPHA_MIN = 0.001;

/** More links, bigger node, as in Obsidian. */
export const nodeRadius = (degree: number): number => 4 + Math.sqrt(degree) * 2;

/** Deterministic phyllotaxis seed (as d3-force does): stable tests, no random. */
function seedPoint(i: number): Point {
  const r = 10 * Math.sqrt(i + 0.5);
  const a = i * Math.PI * (3 - Math.sqrt(5));
  return { x: r * Math.cos(a), y: r * Math.sin(a) };
}

/** Edges of the [[links]] between notes, once per pair and direction. */
export function buildEdges(
  notes: ReadonlyArray<{ readonly path: string; readonly title: string }>,
  bodies: ReadonlyMap<string, string>,
): GraphEdge[] {
  const byTitle = new Map(notes.map((n) => [n.title.toLowerCase(), n.path]));
  const edges = new Map<string, GraphEdge>();
  for (const note of notes) {
    for (const title of noteLinks(bodies.get(note.path) ?? "")) {
      const to = byTitle.get(title);
      if (to && to !== note.path) edges.set(`${note.path}->${to}`, { from: note.path, to });
    }
  }
  return [...edges.values()];
}

/** `prev` keeps known nodes where they were, so new data does not reshuffle the graph. */
export function createSim(
  ids: readonly string[],
  edges: readonly GraphEdge[],
  prev?: ReadonlyMap<string, Point>,
): Sim {
  const nodes: SimNode[] = ids.map((id, i) => ({
    id,
    ...(prev?.get(id) ?? seedPoint(i)),
    vx: 0,
    vy: 0,
    degree: 0,
  }));
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const links: [SimNode, SimNode][] = [];
  for (const edge of edges) {
    const a = byId.get(edge.from);
    const b = byId.get(edge.to);
    if (!a || !b || a === b) continue;
    a.degree++;
    b.degree++;
    links.push([a, b]);
  }
  return { nodes, links };
}

/** Repulsion (scaled by alpha) plus a hard push when two circles would touch. */
function pushApart(a: SimNode, b: SimNode, alpha: number): void {
  const dy = b.y - a.y;
  // Coincident nodes: a fixed nudge instead of dividing by zero.
  const dx = b.x - a.x === 0 && dy === 0 ? 0.5 : b.x - a.x;
  const d2 = dx * dx + dy * dy;
  const d = Math.sqrt(d2);
  const f = (REPULSION * alpha) / d2;
  const min = nodeRadius(a.degree) + nodeRadius(b.degree) + GAP;
  const push = f + (d < min ? (min - d) / d / 2 : 0);
  a.vx -= dx * push;
  a.vy -= dy * push;
  b.vx += dx * push;
  b.vy += dy * push;
}

function pullLinks(sim: Sim, alpha: number): void {
  for (const [a, b] of sim.links) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d = Math.hypot(dx, dy) || 1;
    const f = ((d - LINK_LENGTH) / d) * LINK_STRENGTH * alpha;
    a.vx += dx * f;
    a.vy += dy * f;
    b.vx -= dx * f;
    b.vy -= dy * f;
  }
}

function move(n: SimNode, alpha: number): void {
  if (n.fx !== undefined && n.fy !== undefined) {
    n.x = n.fx;
    n.y = n.fy;
    n.vx = n.vy = 0;
    return;
  }
  n.vx = (n.vx - n.x * GRAVITY * alpha) * VELOCITY_KEEP;
  n.vy = (n.vy - n.y * GRAVITY * alpha) * VELOCITY_KEEP;
  n.x += n.vx;
  n.y += n.vy;
}

/** One simulation step; alpha (1 → 0) is the temperature that calms the graph down. */
export function tickSim(sim: Sim, alpha: number): void {
  const nodes = sim.nodes;
  nodes.forEach((a, i) => {
    for (let j = i + 1; j < nodes.length; j++) {
      const b = nodes[j];
      if (b) pushApart(a, b, alpha);
    }
  });
  pullLinks(sim, alpha);
  for (const n of nodes) move(n, alpha);
}
