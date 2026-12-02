// Ported from Alek Notes (src/hooks/useArrival.ts). After every move: scroll to the top (or back
// where you were on Back/Forward), briefly highlight the arriving node and animate Back/Forward,
// which do not go through the view transition.
import { useLocation } from "@tanstack/react-router";
import { useLayoutEffect, useRef, type RefObject } from "react";

import { pickedOn, takePushPending } from "./zoom";

const HIGHLIGHT_MS = 1400;
const WAIT_FOR_NODE_MS = 3000;
const scrollByEntry = new Map<string, number>();

export function useNotesArrival(scrollerRef: RefObject<HTMLElement | null>) {
  const location = useLocation();
  const lastIndex = useRef<number | null>(null);
  const key = location.state.__TSR_key ?? location.href;
  const index = location.state.__TSR_index;
  const arrive = location.state.notesArrive;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- scroll, highlight and focus are DOM work on each history entry
  useLayoutEffect(() => {
    const pushed = takePushPending();
    const prev = lastIndex.current;
    lastIndex.current = index;
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const pop = !pushed && prev !== null && index !== prev;
    if (pop) animatePop(scroller, index < prev ? "out" : "in");
    if (pushed || pop) scroller.scrollTop = pop ? (scrollByEntry.get(key) ?? 0) : 0;
    const target = arrive ?? (pop ? pickedOn(key) : undefined);
    const stopHighlight = target ? whenNode(scroller, target, highlight) : undefined;
    const stopTracking = trackScroll(scroller, key);
    return () => {
      stopHighlight?.();
      stopTracking();
    };
  }, [key, index, arrive, scrollerRef]);
}

function trackScroll(scroller: HTMLElement, key: string): () => void {
  const onScroll = () => scrollByEntry.set(key, scroller.scrollTop);
  scroller.addEventListener("scroll", onScroll, { passive: true });
  return () => scroller.removeEventListener("scroll", onScroll);
}

function animatePop(scroller: HTMLElement, dir: "in" | "out") {
  scroller.dataset.pop = dir;
  window.setTimeout(() => delete scroller.dataset.pop, 260);
}

/** Runs `run` on the node now or once it renders (a note's body may still be loading). */
function whenNode(root: HTMLElement, id: string, run: (el: HTMLElement) => () => void) {
  const find = () => root.querySelector<HTMLElement>(`[data-node="${CSS.escape(id)}"]`);
  const found = find();
  if (found) return run(found);
  let stop: (() => void) | undefined;
  const observer = new MutationObserver(() => {
    const el = find();
    if (!el) return;
    observer.disconnect();
    stop = run(el);
  });
  observer.observe(root, { childList: true, subtree: true });
  const timer = window.setTimeout(() => observer.disconnect(), WAIT_FOR_NODE_MS);
  return () => {
    observer.disconnect();
    window.clearTimeout(timer);
    stop?.();
  };
}

/** Brief highlight and focus, without opening the keyboard on a phone. */
function highlight(el: HTMLElement): () => void {
  el.setAttribute("data-arrive", "");
  const rect = el.getBoundingClientRect();
  if (rect.bottom < 0 || rect.top > window.innerHeight) el.scrollIntoView({ block: "center" });
  const focusable = el.matches("a, button, [tabindex]")
    ? el
    : el.querySelector<HTMLElement>("a, button, [tabindex]");
  focusable?.focus({ preventScroll: true });
  const timer = window.setTimeout(() => el.removeAttribute("data-arrive"), HIGHLIGHT_MS);
  return () => {
    window.clearTimeout(timer);
    el.removeAttribute("data-arrive");
  };
}
