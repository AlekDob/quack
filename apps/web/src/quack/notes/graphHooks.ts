// Ported from Alek Notes (useGraphSim.ts, usePanZoom.ts): the force simulation runs a frame at a time
// until the graph calms down; wheel or pinch zooms around the point, dragging the background pans.
import { useEffect, useRef, useState, type PointerEvent, type RefObject } from "react";

import {
  ALPHA_DECAY,
  ALPHA_MIN,
  createSim,
  tickSim,
  type GraphEdge,
  type Point,
  type Sim,
} from "./lib/forceLayout";

const positionsOf = (sim: Sim) => new Map(sim.nodes.map((n) => [n.id, { x: n.x, y: n.y }]));

/** New data restarts from the old positions with little energy, so the graph does not reshuffle. */
export function useGraphSim(ids: readonly string[], edges: readonly GraphEdge[]) {
  const signature = `${ids.join("\n")}|${edges.map((e) => `${e.from}>${e.to}`).join("\n")}`;
  const [state, setState] = useState(() => ({ signature, sim: createSim(ids, edges), energy: 1 }));
  if (state.signature !== signature) {
    setState({ signature, sim: createSim(ids, edges, positionsOf(state.sim)), energy: 0.1 });
  }
  const { sim, energy } = state;
  const alpha = useRef(0);
  const raf = useRef(0);
  const [, setFrame] = useState(0);
  const run = () => {
    if (raf.current) return;
    const step = () => {
      tickSim(sim, alpha.current);
      alpha.current *= ALPHA_DECAY;
      setFrame((f) => f + 1);
      raf.current = alpha.current > ALPHA_MIN ? requestAnimationFrame(step) : 0;
    };
    raf.current = requestAnimationFrame(step);
  };
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- drives requestAnimationFrame for a new simulation only; run is a fresh closure each render
  useEffect(() => {
    alpha.current = energy;
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- restarts only for a new simulation; run is a fresh closure each render
    run();
    return () => {
      cancelAnimationFrame(raf.current);
      raf.current = 0;
    };
  }, [sim, energy]);
  /** Dragging a node wakes the graph up, so its neighbours follow. */
  const reheat = () => {
    alpha.current = Math.max(alpha.current, 0.3);
    run();
  };
  return { sim, reheat };
}

/** translate(x,y) scale(k), on top of the svg centre where the graph's 0,0 lives. */
export interface View {
  readonly x: number;
  readonly y: number;
  readonly k: number;
}

const clampK = (k: number) => Math.min(4, Math.max(0.2, k));

/** Same zoom anchored at `p`: the point under the cursor or fingers stays put. */
const zoomView = (v: View, p: Point, factor: number): View => {
  const k = clampK(v.k * factor);
  const f = k / v.k;
  return { k, x: p.x - (p.x - v.x) * f, y: p.y - (p.y - v.y) * f };
};

export function usePanZoom(svgRef: RefObject<SVGSVGElement | null>) {
  const [view, setView] = useState<View>({ x: 0, y: 0, k: 1 });
  const pointers = useRef(new Map<number, Point>());
  const local = (cx: number, cy: number): Point => {
    const r = svgRef.current?.getBoundingClientRect();
    return r ? { x: cx - r.left - r.width / 2, y: cy - r.top - r.height / 2 } : { x: 0, y: 0 };
  };
  const toGraph = (cx: number, cy: number): Point => {
    const p = local(cx, cy);
    return { x: (p.x - view.x) / view.k, y: (p.y - view.y) / view.k };
  };
  useFitAndWheel(svgRef, setView);
  const onPointerMove = (e: PointerEvent<SVGSVGElement>) => {
    const ps = pointers.current;
    const prev = ps.get(e.pointerId);
    if (!prev) return;
    const next = { x: e.clientX, y: e.clientY };
    const other = [...ps.entries()].find(([id]) => id !== e.pointerId)?.[1];
    ps.set(e.pointerId, next);
    if (!other)
      return setView((v) => ({ ...v, x: v.x + next.x - prev.x, y: v.y + next.y - prev.y }));
    // Two fingers: zoom by how much their distance changed, around their midpoint.
    const before = Math.hypot(prev.x - other.x, prev.y - other.y) || 1;
    const factor = Math.hypot(next.x - other.x, next.y - other.y) / before;
    setView((v) => zoomView(v, local((next.x + other.x) / 2, (next.y + other.y) / 2), factor));
  };
  const onPointerDown = (e: PointerEvent<SVGSVGElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const onPointerUp = (e: PointerEvent<SVGSVGElement>) => void pointers.current.delete(e.pointerId);
  const handlers = { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp };
  return { view, toGraph, handlers };
}

/** Starts zoomed out on small screens; React's onWheel is passive, so the wheel needs a native listener. */
function useFitAndWheel(
  svgRef: RefObject<SVGSVGElement | null>,
  setView: (f: (v: View) => View) => void,
) {
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- measures the svg once and listens to its native wheel events
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const fit = el.getBoundingClientRect();
    setView(() => ({ x: 0, y: 0, k: clampK(Math.min(1, Math.min(fit.width, fit.height) / 560)) }));
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const p = { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 };
      setView((v) => zoomView(v, p, Math.exp(-e.deltaY * 0.002)));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [svgRef, setView]);
}
