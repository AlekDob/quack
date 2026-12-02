// Ported from Alek Notes (src/lib/zoom.ts, hooks/useZoomNav.ts): moves between nodes zoom with the
// View Transitions API. The tapped element becomes the arriving node's title (zoom in) and back.
// Without support, or with reduced motion, it just navigates.
import { useNavigate, useRouter } from "@tanstack/react-router";
import type { MouseEvent } from "react";

import type { NotesSearch } from "./lib/notesSearch";

declare module "@tanstack/react-router" {
  interface HistoryState {
    /** data-node id to highlight when Notes lands on this entry. */
    notesArrive?: string;
    /** Where a cross link was followed from: shown as "from …", never as a parent. */
    notesFrom?: NotesOrigin;
  }
}

export interface NotesOrigin {
  readonly label: string;
  readonly search: NotesSearch;
  readonly index: number;
}

export type ZoomDir = "in" | "out";

interface ZoomOptions {
  readonly dir: ZoomDir;
  /** The element the user picked: it morphs into the next node's title. */
  readonly source?: Element | null;
  /** data-node id to highlight on arrival (zoom out: the child we came from). */
  readonly arrive?: string;
  /** Label of the page a cross link starts from; omit for moves in the real hierarchy. */
  readonly fromLabel?: string;
}

const NAME = "node";
const NAMED = ".node-title, [data-arrive]";

/** Left click without modifiers: the others keep the browser's behaviour (new tab and so on). */
export const plainClick = (e: MouseEvent) =>
  !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0);

const reducedMotion = () =>
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/**
 * Runs `update` inside a view transition. In the old snapshot every other candidate is muted,
 * because a duplicate name aborts the transition; names come back before the update, so the new
 * snapshot picks its own target through CSS (html[data-nav]).
 */
function zoomTransition(dir: ZoomDir, source: Element | null, update: () => Promise<void>) {
  if (typeof document.startViewTransition !== "function" || reducedMotion()) return void update();
  const muted = [...document.querySelectorAll<HTMLElement>(NAMED)];
  for (const el of muted) el.style.viewTransitionName = "none";
  if (source instanceof HTMLElement) source.style.viewTransitionName = NAME;
  document.documentElement.dataset.nav = dir;
  const transition = document.startViewTransition(async () => {
    for (const el of [...muted, source]) {
      if (el instanceof HTMLElement) el.style.viewTransitionName = "";
    }
    await update();
  });
  void transition.finished.finally(() => delete document.documentElement.dataset.nav);
}

/** Name of the page a cross link starts from: data-page-label, else the page title. */
export function pageLabel(fallback: string): string {
  const labelled = document.querySelector<HTMLElement>("[data-page-label]")?.dataset.pageLabel;
  return labelled || document.querySelector(".quack-notes h1")?.textContent?.trim() || fallback;
}

const pickedByEntry = new Map<string, string>();
let pushPending = false;

/** The node picked on a history entry, highlighted again when Back returns to it. */
export const pickedOn = (key: string) => pickedByEntry.get(key);

/** True once after a Notes navigation this module started (not Back or Forward). */
export function takePushPending(): boolean {
  const pending = pushPending;
  pushPending = false;
  return pending;
}

/** navigate() with the zoom transition, the origin of cross links and memory of the picked node. */
export function useZoomNav() {
  const navigate = useNavigate();
  const router = useRouter();
  return (search: NotesSearch, { dir, source, arrive, fromLabel }: ZoomOptions) => {
    const here = router.state.location;
    const picked = source?.closest("[data-node]")?.getAttribute("data-node");
    if (picked) pickedByEntry.set(here.state.__TSR_key ?? here.href, picked);
    const from = fromLabel
      ? { label: fromLabel, search: here.search as NotesSearch, index: here.state.__TSR_index }
      : undefined;
    const state = {
      ...(arrive ? { notesArrive: arrive } : {}),
      ...(from ? { notesFrom: from } : {}),
    };
    pushPending = true;
    zoomTransition(dir, source ?? null, () => navigate({ to: "/notes", search, state }));
  };
}
