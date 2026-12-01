// Adapted from Alek Notes, src/pages/GraphPage.tsx
import type { Papero } from "@t3tools/contracts";
import { useNavigate } from "@tanstack/react-router";
import { useGT } from "gt-react";
import { useRef, useState, type PointerEvent } from "react";

import { useArrival } from "../hooks/useArrival.ts";
import { useGraphSim, type FrameNode, type GraphFrame } from "../hooks/useGraphSim.ts";
import { usePanZoom } from "../hooks/usePanZoom.ts";
import { nodeRadius, type Point } from "../lib/forceLayout.ts";
import { noteTarget } from "../lib/routes.ts";
import { PALETTE } from "../lib/typeColors.ts";
import { buildGraph, type VaultNote } from "../lib/vault.ts";
import { graphGroup, type GraphGroup } from "../lib/visibility.ts";
import { useNotes } from "../ui/NotesContext.ts";

// An Obsidian-like graph: force layout, bigger node = more links, hover lights the neighbours
// and dims the rest, names show when zoomed in.

/** Labels appear past this zoom (or on hover), so the zoomed-out graph stays clean. */
const LABEL_ZOOM = 0.9;
const JOURNAL_COLOR = "#d97706";
// Paperi take the other palette colours, by a hash of their id: stable across sessions.
const PAPERO_COLORS = PALETTE.filter((color) => color !== JOURNAL_COLOR);

function paperoColor(id: string) {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return PAPERO_COLORS[hash % PAPERO_COLORS.length]!;
}

const groupColor = (group: GraphGroup) =>
  group.kind === "journal"
    ? JOURNAL_COLOR
    : group.kind === "private"
      ? "var(--n-ink-muted)"
      : group.kind === "papero"
        ? paperoColor(group.papero.id)
        : "var(--n-bullet)";

/** Hovered node + its direct neighbours; null when nothing is hovered. */
function neighboursOf(frame: GraphFrame, id: string | null): ReadonlySet<string> | null {
  if (!id) return null;
  const near = new Set([id]);
  for (const [a, b] of frame.links) {
    if (a.id === id) near.add(b.id);
    if (b.id === id) near.add(a.id);
  }
  return near;
}

/** Drag a node (pinned while held, released after); a tap without movement opens the note. */
function useNodeDrag(
  toGraph: (cx: number, cy: number) => Point,
  pin: (id: string, point: Point | null) => void,
  open: (id: string) => void,
) {
  const drag = useRef<{ id: string; start: Point; moved: boolean } | null>(null);
  return {
    onPointerDown: (id: string, event: PointerEvent<SVGGElement>) => {
      event.stopPropagation(); // not a pan of the background
      if (event.button !== 0) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = { id, start: { x: event.clientX, y: event.clientY }, moved: false };
    },
    onPointerMove: (event: PointerEvent<SVGGElement>) => {
      const current = drag.current;
      const distance = current
        ? Math.hypot(event.clientX - current.start.x, event.clientY - current.start.y)
        : 0;
      if (!current || (!current.moved && distance < 4)) return;
      current.moved = true;
      pin(current.id, toGraph(event.clientX, event.clientY));
    },
    onPointerUp: () => {
      const current = drag.current;
      drag.current = null;
      if (!current) return;
      pin(current.id, null);
      if (!current.moved) open(current.id);
    },
  };
}

export function GraphPage() {
  const gt = useGT();
  const navigate = useNavigate();
  const { vault, paperi } = useNotes();
  const graph = buildGraph(vault);
  const { frame, pin } = useGraphSim(graph);
  const { view, toGraph, svgRef, handlers } = usePanZoom();
  const [hovered, setHovered] = useState<string | null>(null);
  const open = (id: string) => void navigate({ to: "/notes", search: noteTarget(id) });
  const drag = useNodeDrag(toGraph, pin, open);
  useArrival(true);
  const near = frame ? neighboursOf(frame, hovered) : null;
  return (
    <div>
      <h1 data-n="page-title">{gt("Graph", { $context: "page title: the notes' link graph" })}</h1>
      <p data-n="page-sub">
        {gt(
          "{notes, plural, =1 {1 note} other {{notes} notes}} · {links, plural, =1 {1 [[wiki]] link} other {{links} [[wiki]] links}}",
          {
            notes: graph.nodes.length,
            links: graph.edges.length,
          },
        )}
      </p>
      <svg ref={svgRef} data-n="graph" aria-label={gt("Graph of the links")} {...handlers}>
        <g data-n="graph-center">
          <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
            {frame?.links.map(([a, b]) => {
              const hot = hovered !== null && (a.id === hovered || b.id === hovered);
              const state = hovered === null ? "" : hot ? " is-hot" : " is-dim";
              return (
                <line
                  key={`${a.id}->${b.id}`}
                  data-n={`graph-edge${state}`}
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                />
              );
            })}
            {frame?.nodes.map((node) => (
              <GraphNode
                key={node.id}
                node={node}
                note={vault.byPath.get(node.id)}
                color={groupColor(
                  graphGroup(
                    vault.byPath.get(node.id) ?? { path: node.id, agents: "tutti" },
                    paperi,
                  ),
                )}
                look={`graph-node${near === null ? "" : near.has(node.id) ? " is-hot" : " is-dim"}${view.k > LABEL_ZOOM || near?.has(node.id) ? " has-label" : ""}`}
                drag={drag}
                open={open}
                setHovered={setHovered}
              />
            ))}
          </g>
        </g>
      </svg>
      <GraphLegend
        paperi={paperi.filter((papero) =>
          vault.notes.some((note) => {
            const group = graphGroup(note, paperi);
            return group.kind === "papero" && group.papero.id === papero.id;
          }),
        )}
      />
    </div>
  );
}

function GraphNode({
  node,
  note,
  color,
  look,
  drag,
  open,
  setHovered,
}: {
  readonly node: FrameNode;
  readonly note: VaultNote | undefined;
  readonly color: string;
  /** Its data-n tokens: hover state and label visibility. */
  readonly look: string;
  readonly drag: ReturnType<typeof useNodeDrag>;
  readonly open: (id: string) => void;
  readonly setHovered: (id: string | null) => void;
}) {
  const title = note?.title ?? node.id;
  const r = nodeRadius(node.degree);
  return (
    <g
      data-n={look}
      role="link"
      tabIndex={0}
      aria-label={note?.supertag ? `${title} · ${note.supertag}` : title}
      onPointerEnter={() => setHovered(node.id)}
      onPointerLeave={() => setHovered(null)}
      onPointerDown={(event) => drag.onPointerDown(node.id, event)}
      onPointerMove={drag.onPointerMove}
      onPointerUp={drag.onPointerUp}
      onKeyDown={(event) => {
        if (event.key === "Enter") open(node.id);
      }}
    >
      <circle cx={node.x} cy={node.y} r={r} style={{ fill: color }} />
      <text x={node.x} y={node.y + r + 12} textAnchor="middle">
        {title}
      </text>
    </g>
  );
}

/** Which colour is which: journal, notes, each Papero's memory, private notes. */
function GraphLegend({ paperi }: { readonly paperi: readonly Papero[] }) {
  const gt = useGT();
  const entries = [
    {
      key: "journal",
      color: groupColor({ kind: "journal" }),
      label: gt("Journal", { $context: "daily notes" }),
    },
    {
      key: "note",
      color: groupColor({ kind: "note" }),
      label: gt("Notes", { $context: "graph legend: normal notes" }),
    },
    ...paperi.map((papero) => ({
      key: papero.id,
      color: groupColor({ kind: "papero", papero }),
      label: gt("Memory of {name}", {
        name: papero.name,
        $context: "a note a Papero (agent) keeps",
      }),
    })),
    {
      key: "private",
      color: groupColor({ kind: "private" }),
      label: gt("Only you", { $context: "graph legend: notes no agent reads" }),
    },
  ];
  return (
    <ul data-n="graph-legend" aria-label={gt("Legend")}>
      {entries.map((entry) => (
        <li key={entry.key}>
          <span data-n="graph-legend-dot" style={{ background: entry.color }} />
          {entry.label}
        </li>
      ))}
    </ul>
  );
}
