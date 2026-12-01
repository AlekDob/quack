// Adapted from Alek Notes, src/hooks/useArrival.ts
import { useLocation, useRouter } from "@tanstack/react-router";
import { useEffect, useLayoutEffect } from "react";

import { recall, rememberScroll } from "../lib/navMemory.ts";
import { useNotes } from "../ui/NotesContext.ts";
import { historyKey } from "./useZoomNav.ts";

const HIGHLIGHT_MS = 1400;
const POP_MS = 260;

// Shared by every page: a page mounts fresh on Back, and must still know it was a Back.
const history = { action: "PUSH", lastIdx: -1, loaded: false };

/**
 * After every navigation: restores the scroll (Back/Forward), briefly highlights the arriving
 * node (or the one you left from) and animates Back/Forward, which skip the View Transition.
 * Each page calls it with its own `ready`: a note's blocks arrive after its body does.
 */
export function useArrival(ready: boolean) {
  const { scroller } = useNotes();
  const location = useLocation();
  const router = useRouter();
  const key = historyKey(location.state);
  const arrive = location.state.quackNotesNav?.arrive;
  const idx = location.state.__TSR_index;

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- records whether the router's history moved by Back/Forward or by a push
  useEffect(
    () => router.history.subscribe(({ action }) => void (history.action = action.type)),
    [router],
  );

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- scroll, highlight and pop animation of the scroll container, once per history entry
  useLayoutEffect(() => {
    if (!ready || scroller === null) return;
    const pop = history.loaded && /^(BACK|FORWARD|GO)$/.test(history.action);
    history.loaded = true;
    const memory = recall(key);
    if (pop && idx !== history.lastIdx) animatePop(scroller, idx < history.lastIdx ? "out" : "in");
    history.lastIdx = idx;
    scrollToTop(scroller, pop ? (memory.scroll ?? 0) : 0);
    const target = arrive ?? (pop ? memory.picked : undefined);
    const stop = target ? highlight(scroller, target) : undefined;
    let top = scroller.scrollTop;
    const onScroll = () => void (top = scroller.scrollTop);
    scroller.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      stop?.();
      scroller.removeEventListener("scroll", onScroll);
      rememberScroll(key, top);
    };
  }, [key, ready, scroller, arrive, idx]);
}

// Outside the hook: the React Compiler forbids mutating a hook value in place.
function scrollToTop(scroller: HTMLElement, top: number) {
  scroller.scrollTop = top;
}

function animatePop(scroller: HTMLElement, dir: "in" | "out") {
  scroller.dataset.pop = dir;
  window.setTimeout(() => delete scroller.dataset.pop, POP_MS);
}

/** Brief highlight + focus on the node, without stealing the keyboard on touch screens. */
function highlight(scroller: HTMLElement, id: string): () => void {
  const element = scroller.querySelector<HTMLElement>(`[data-node="${CSS.escape(id)}"]`);
  if (!element) return () => {};
  element.setAttribute("data-arrive", "");
  const rect = element.getBoundingClientRect();
  // Only when fully out of sight: a restored scroll position must not be nudged.
  if (rect.bottom < 0 || rect.top > window.innerHeight) element.scrollIntoView({ block: "center" });
  const focusable = element.matches("a, button, [tabindex]")
    ? element
    : element.querySelector<HTMLElement>("a, button, [tabindex]");
  focusable?.focus({ preventScroll: true });
  const timer = window.setTimeout(() => element.removeAttribute("data-arrive"), HIGHLIGHT_MS);
  return () => {
    window.clearTimeout(timer);
    element.removeAttribute("data-arrive");
  };
}
