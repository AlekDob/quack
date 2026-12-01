// Adapted from Alek Notes, src/hooks/usePanZoom.ts
import { useEffect, useRef, useState, type PointerEvent } from "react";

import type { Point } from "../lib/forceLayout.ts";

/** translate(x,y) scale(k), applied on top of the svg centre (where the graph's 0,0 lives). */
export interface View {
  readonly x: number;
  readonly y: number;
  readonly k: number;
}

const clampK = (k: number) => Math.min(4, Math.max(0.2, k));

/** Same zoom, anchored at `p`: the point under the cursor or fingers stays put. */
const zoomView = (view: View, p: Point, factor: number): View => {
  const k = clampK(view.k * factor);
  const f = k / view.k;
  return { k, x: p.x - (p.x - view.x) * f, y: p.y - (p.y - view.y) * f };
};

/**
 * The graph view like Obsidian: wheel or pinch zooms around the point, dragging the background
 * pans. Mouse, trackpad and fingers alike.
 */
export function usePanZoom() {
  const [svg, setSvg] = useState<SVGSVGElement | null>(null);
  const [view, setView] = useState<View>({ x: 0, y: 0, k: 1 });
  const pointers = useRef(new Map<number, Point>());

  // Screen point → offset from the svg centre.
  const local = (cx: number, cy: number): Point => {
    const rect = svg?.getBoundingClientRect();
    return rect
      ? { x: cx - rect.left - rect.width / 2, y: cy - rect.top - rect.height / 2 }
      : { x: 0, y: 0 };
  };
  const toGraph = (cx: number, cy: number): Point => {
    const p = local(cx, cy);
    return { x: (p.x - view.x) / view.k, y: (p.y - view.y) / view.k };
  };

  // Starts zoomed out on small screens, so the whole graph fits.
  const svgRef = (element: SVGSVGElement | null) => {
    if (element === null || element === svg) return;
    setSvg(element);
    const rect = element.getBoundingClientRect();
    setView({ x: 0, y: 0, k: clampK(Math.min(1, Math.min(rect.width, rect.height) / 560)) });
  };

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- a native, non-passive wheel listener: React's onWheel cannot stop the page from scrolling
  useEffect(() => {
    if (svg === null) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = svg.getBoundingClientRect();
      const p = {
        x: event.clientX - rect.left - rect.width / 2,
        y: event.clientY - rect.top - rect.height / 2,
      };
      setView((current) => zoomView(current, p, Math.exp(-event.deltaY * 0.002)));
    };
    svg.addEventListener("wheel", onWheel, { passive: false });
    return () => svg.removeEventListener("wheel", onWheel);
  }, [svg]);

  const onPointerDown = (event: PointerEvent<SVGSVGElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
  };
  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const all = pointers.current;
    const prev = all.get(event.pointerId);
    if (!prev) return;
    const next = { x: event.clientX, y: event.clientY };
    const other = [...all.entries()].find(([id]) => id !== event.pointerId)?.[1];
    all.set(event.pointerId, next);
    if (!other) {
      setView((current) => ({
        ...current,
        x: current.x + next.x - prev.x,
        y: current.y + next.y - prev.y,
      }));
      return;
    }
    // Two fingers: zoom by how much their distance changed, around their midpoint.
    const factor =
      Math.hypot(next.x - other.x, next.y - other.y) /
      (Math.hypot(prev.x - other.x, prev.y - other.y) || 1);
    const middle = local((next.x + other.x) / 2, (next.y + other.y) / 2);
    setView((current) => zoomView(current, middle, factor));
  };
  const onPointerUp = (event: PointerEvent<SVGSVGElement>) =>
    void pointers.current.delete(event.pointerId);

  return {
    view,
    toGraph,
    svgRef,
    handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp },
  };
}
