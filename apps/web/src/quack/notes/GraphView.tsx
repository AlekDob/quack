/* oxlint-disable shadcn/no-unknown-classes -- Alek Notes look lives in notes*.css: outliner surfaces, rendered markdown and pseudo-element dots Tailwind cannot express. */
// Ported from Alek Notes (pages/GraphPage.tsx): Obsidian's graph. Force layout, more links = bigger
// node, hovering lights the neighbours and dims the rest, names show when zoomed in.
import type { NoteSummary } from "@t3tools/contracts";
import { useGT } from "gt-react";
import { useEffect, useRef, useState, type PointerEvent } from "react";

import { useGraphSim, usePanZoom } from "./graphHooks";
import { buildEdges, nodeRadius, type Point, type Sim, type SimNode } from "./lib/forceLayout";
import { asSupertag, nodeStyle } from "./lib/nodeType";
import { noteSearch } from "./lib/notesSearch";
import { useNote } from "./notesData";
import { useNotesContext } from "./notesContext";
import { useZoomNav } from "./zoom";

/** Labels show past this zoom (or on hover), so the zoomed-out graph stays clean. */
const LABEL_ZOOM = 0.9;

export function GraphView() {
  const gt = useGT();
  const { notes, embed } = useNotesContext();
  const svgRef = useRef<SVGSVGElement>(null);
  const [bodies, setBodies] = useState<ReadonlyMap<string, string>>(new Map());
  const edges = buildEdges(notes, bodies);
  const { sim, reheat } = useGraphSim(
    notes.map((n) => n.path),
    edges,
  );
  const { view, toGraph, handlers } = usePanZoom(svgRef);
  const [hovered, setHovered] = useState<string | null>(null);
  const near = neighboursOf(sim, hovered);
  const zoom = useZoomNav();
  const open = (id: string) => zoom(noteSearch(id, undefined, embed), { dir: "in" });
  const drag = useNodeDrag(toGraph, reheat, open);
  const onBody = (path: string, body: string) =>
    setBodies((prev) => (prev.get(path) === body ? prev : new Map(prev).set(path, body)));
  return (
    <div>
      <h1 className="page-title">{gt("Graph")}</h1>
      <p className="page-sub">
        {gt("{notes} notes · {links} [[wiki]] links", { notes: notes.length, links: edges.length })}
      </p>
      {notes.map((note) => (
        <BodyProbe key={note.path} path={note.path} onBody={onBody} />
      ))}
      <svg ref={svgRef} className="graph" aria-label={gt("Graph of the links")} {...handlers}>
        <g className="graph-center">
          <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
            <GraphLinks sim={sim} hovered={hovered} />
            {sim.nodes.map((node) => (
              <GraphNode
                key={node.id}
                node={node}
                note={notes.find((n) => n.path === node.id)}
                state={near === null ? "" : near.has(node.id) ? " is-hot" : " is-dim"}
                label={view.k > LABEL_ZOOM || !!near?.has(node.id)}
                {...{ open, drag, setHovered }}
              />
            ))}
          </g>
        </g>
      </svg>
    </div>
  );
}

/**
 * The note list carries no bodies, so each note's live body is read to find its [[links]].
 * ponytail: one subscription per note; add the links to NoteSummary on the server past ~500 notes.
 */
function BodyProbe(props: {
  readonly path: string;
  readonly onBody: (path: string, body: string) => void;
}) {
  const { environmentId } = useNotesContext();
  const body = useNote(environmentId, props.path).note?.body;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- reports a body from its live subscription; onBody is a fresh closure that only sets state
  useEffect(() => {
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- onBody is a fresh closure that only sets state
    if (body !== undefined) props.onBody(props.path, body);
  }, [body, props.path]);
  return null;
}

/** The hovered node and its direct neighbours; null when nothing is hovered. */
function neighboursOf(sim: Sim, id: string | null): Set<string> | null {
  if (!id) return null;
  const near = new Set([id]);
  for (const [a, b] of sim.links) {
    if (a.id === id) near.add(b.id);
    if (b.id === id) near.add(a.id);
  }
  return near;
}

/** Drag a node (pinned while held); a tap without movement opens the note. */
function useNodeDrag(
  toGraph: (cx: number, cy: number) => Point,
  reheat: () => void,
  open: (id: string) => void,
) {
  const drag = useRef<{ node: SimNode; start: Point; moved: boolean } | null>(null);
  const onPointerDown = (node: SimNode) => (e: PointerEvent<SVGGElement>) => {
    e.stopPropagation();
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { node, start: { x: e.clientX, y: e.clientY }, moved: false };
  };
  const onPointerMove = (e: PointerEvent<SVGGElement>) => {
    const d = drag.current;
    if (!d || (!d.moved && Math.hypot(e.clientX - d.start.x, e.clientY - d.start.y) < 4)) return;
    d.moved = true;
    const p = toGraph(e.clientX, e.clientY);
    d.node.fx = p.x;
    d.node.fy = p.y;
    reheat();
  };
  const onPointerUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    d.node.fx = d.node.fy = undefined;
    if (!d.moved) open(d.node.id);
  };
  return { onPointerDown, onPointerMove, onPointerUp };
}

function GraphLinks({ sim, hovered }: { readonly sim: Sim; readonly hovered: string | null }) {
  return sim.links.map(([a, b]) => {
    const hot = hovered !== null && (a.id === hovered || b.id === hovered);
    const state = hovered === null ? "" : hot ? " is-hot" : " is-dim";
    return (
      <line
        key={`${a.id}->${b.id}`}
        className={`graph-edge${state}`}
        x1={a.x}
        y1={a.y}
        x2={b.x}
        y2={b.y}
      />
    );
  });
}

function GraphNode(props: {
  readonly node: SimNode;
  readonly note: NoteSummary | undefined;
  readonly state: string;
  readonly label: boolean;
  readonly open: (id: string) => void;
  readonly drag: ReturnType<typeof useNodeDrag>;
  readonly setHovered: (id: string | null) => void;
}) {
  const { node, drag } = props;
  const title = props.note?.title ?? node.id;
  const style = nodeStyle(props.note ? asSupertag(props.note.tags) : null);
  const r = nodeRadius(node.degree);
  return (
    <g
      className={`graph-node${props.state}${props.label ? " has-label" : ""}`}
      role="link"
      tabIndex={0}
      aria-label={style.label ? `${title} · ${style.label}` : title}
      onPointerEnter={() => props.setHovered(node.id)}
      onPointerLeave={() => props.setHovered(null)}
      onPointerDown={drag.onPointerDown(node)}
      onPointerMove={drag.onPointerMove}
      onPointerUp={drag.onPointerUp}
      onKeyDown={(e) => {
        if (e.key === "Enter") props.open(node.id);
      }}
    >
      <circle cx={node.x} cy={node.y} r={r} style={{ fill: style.color }} />
      <text x={node.x} y={node.y + r + 12} textAnchor="middle">
        {title}
      </text>
    </g>
  );
}
