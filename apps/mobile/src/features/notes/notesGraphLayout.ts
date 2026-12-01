// Alek Notes' force layout (src/lib/forceLayout.ts), run to rest in one go: the phone draws the
// settled graph once instead of animating it.
import type { QuackNoteMeta } from "@t3tools/contracts";
import { noteTitleFromPath } from "@t3tools/shared/quackNotes";

import { noteKind, type NoteKind } from "./noteKinds";

export interface GraphNode {
  readonly id: string;
  readonly label: string;
  readonly kind: NoteKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  degree: number;
}

export interface NotesGraph {
  readonly nodes: ReadonlyArray<GraphNode>;
  readonly links: ReadonlyArray<readonly [GraphNode, GraphNode]>;
}

const LINK_LENGTH = 60;
const LINK_STRENGTH = 0.3;
const REPULSION = 400;
const GRAVITY = 0.07;
const VELOCITY_KEEP = 0.6;
const GAP = 6;
const ALPHA_DECAY = 0.977;
const ALPHA_MIN = 0.001;
// ponytail: O(n²) repulsion on the JS thread; past ~400 notes it shows the newest only.
export const GRAPH_MAX_NOTES = 400;

export const graphNodeRadius = (degree: number) => 4 + Math.sqrt(degree) * 2;

function seedPoint(index: number) {
  const radius = 10 * Math.sqrt(index + 0.5);
  const angle = index * Math.PI * (3 - Math.sqrt(5));
  return { x: radius * Math.cos(angle), y: radius * Math.sin(angle) };
}

/** Notes and their [[links]] (the index's `links`), as Alek Notes' buildGraph draws them. */
export function buildNotesGraph(index: ReadonlyMap<string, QuackNoteMeta>): NotesGraph {
  const notes = [...index.values()]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, GRAPH_MAX_NOTES);
  const nodes = notes.map((note, at) => ({
    id: note.path,
    label: noteTitleFromPath(note.path),
    kind: noteKind(note.path, note.agents),
    ...seedPoint(at),
    vx: 0,
    vy: 0,
    degree: 0,
  }));
  const byTitle = new Map(nodes.map((node) => [node.label.toLowerCase(), node]));
  const links: Array<readonly [GraphNode, GraphNode]> = [];
  const seen = new Set<string>();
  notes.forEach((note, at) => {
    const from = nodes[at]!;
    for (const title of note.links ?? []) {
      const to = byTitle.get(title.trim().toLowerCase());
      const key = `${from.id}->${to?.id}`;
      if (to === undefined || to === from || seen.has(key)) continue;
      seen.add(key);
      from.degree++;
      to.degree++;
      links.push([from, to]);
    }
  });
  return { nodes, links };
}

function pushApart(a: GraphNode, b: GraphNode, alpha: number) {
  let dx = b.x - a.x;
  const dy = b.y - a.y;
  if (dx === 0 && dy === 0) dx = 0.5;
  const distance2 = dx * dx + dy * dy;
  const distance = Math.sqrt(distance2);
  const force = (REPULSION * alpha) / distance2;
  const min = graphNodeRadius(a.degree) + graphNodeRadius(b.degree) + GAP;
  const overlap = distance < min ? (min - distance) / distance / 2 : 0;
  a.vx -= dx * (force + overlap);
  a.vy -= dy * (force + overlap);
  b.vx += dx * (force + overlap);
  b.vy += dy * (force + overlap);
}

function tick(graph: NotesGraph, alpha: number) {
  const { nodes } = graph;
  for (let i = 0; i < nodes.length; i++)
    for (let j = i + 1; j < nodes.length; j++) pushApart(nodes[i]!, nodes[j]!, alpha);
  for (const [a, b] of graph.links) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const distance = Math.hypot(dx, dy) || 1;
    const force = ((distance - LINK_LENGTH) / distance) * LINK_STRENGTH * alpha;
    a.vx += dx * force;
    a.vy += dy * force;
    b.vx -= dx * force;
    b.vy -= dy * force;
  }
  for (const node of nodes) {
    node.vx = (node.vx - node.x * GRAVITY * alpha) * VELOCITY_KEEP;
    node.vy = (node.vy - node.y * GRAVITY * alpha) * VELOCITY_KEEP;
    node.x += node.vx;
    node.y += node.vy;
  }
}

/** Cools the simulation until it is still (~300 steps), then stops for good. */
export function settleNotesGraph(graph: NotesGraph): NotesGraph {
  for (let alpha = 1; alpha > ALPHA_MIN; alpha *= ALPHA_DECAY) tick(graph, alpha);
  return graph;
}
