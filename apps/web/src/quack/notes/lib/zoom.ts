// Adapted from Alek Notes, src/lib/zoom.ts
// Zoom transitions between nodes with the View Transitions API: the touched element becomes the
// arriving node's title (zoom-in) and the other way round (zoom-out). Without support, or with
// reduced motion, it just navigates.
import type { MouseEvent } from "react";

export type ZoomDir = "in" | "out";

const NAME = "node";

const reducedMotion = () =>
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

type DocWithVT = Document & {
  startViewTransition?: (update: () => Promise<void>) => { finished: Promise<void> };
};

/** Left click without modifiers: the others keep the browser behaviour (new tab, etc.). */
export const plainClick = (event: MouseEvent) =>
  !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0);

/**
 * Runs `update` inside a view transition. `source` becomes the arriving node's title. In the old
 * snapshot every other candidate is muted, because a duplicate name aborts the whole transition;
 * names are restored before the update so the new snapshot picks its own target through CSS
 * (html[data-nav]). The router commits asynchronously, so the update awaits its navigation.
 */
export function zoomTransition(dir: ZoomDir, source: Element | null, update: () => Promise<void>) {
  const doc = document as DocWithVT;
  if (!doc.startViewTransition || reducedMotion()) return void update();
  const muted = [
    ...document.querySelectorAll<HTMLElement>('[data-n~="node-title"], [data-arrive]'),
  ];
  for (const element of muted) element.style.viewTransitionName = "none";
  if (source instanceof HTMLElement) source.style.viewTransitionName = NAME;
  document.documentElement.dataset.nav = dir;
  const transition = doc.startViewTransition(async () => {
    for (const element of [...muted, source])
      if (element instanceof HTMLElement) element.style.viewTransitionName = "";
    await update();
  });
  void transition.finished.finally(() => delete document.documentElement.dataset.nav);
}

/** Name of the page a cross link starts from: data-page-label, else the page h1. */
export function pageLabel(): string | null {
  const labelled = document.querySelector<HTMLElement>("[data-page-label]")?.dataset.pageLabel;
  return (
    labelled || document.querySelector('[data-n~="notes-main"] h1')?.textContent?.trim() || null
  );
}
