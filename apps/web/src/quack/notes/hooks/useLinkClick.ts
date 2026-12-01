// Adapted from Alek Notes, src/hooks/useLinkClick.ts
import { useRouter } from "@tanstack/react-router";
import type { MouseEvent } from "react";

import { wikiHrefToTarget } from "../lib/markdown.ts";
import type { NotesSearch } from "../lib/routes.ts";
import { pageLabel, plainClick } from "../lib/zoom.ts";
import { useZoomNav } from "./useZoomNav.ts";

/**
 * Click handler for rendered markdown: [[links]] zoom into the linked note (a cross link, so it
 * records the origin instead of a parent), external ones open a new tab.
 */
export function useLinkClick() {
  const open = useOpenNote();
  return (event: MouseEvent) => {
    const anchor = (event.target as HTMLElement).closest("a");
    const href = anchor?.getAttribute("href");
    if (!anchor || !href) return;
    const target = wikiHrefToTarget(href);
    if (target) {
      event.preventDefault();
      event.stopPropagation();
      open(target, anchor, event);
    } else if (/^https?:/.test(href)) {
      event.preventDefault();
      event.stopPropagation();
      window.open(href, "_blank", "noopener,noreferrer");
    }
  };
}

/** Opens a linked note as a cross link (records the origin); ⌘/middle click opens a new tab. */
export function useOpenNote() {
  const zoom = useZoomNav();
  const router = useRouter();
  return (to: NotesSearch, source: Element, event: MouseEvent) => {
    if (plainClick(event)) zoom(to, { dir: "in", source, arrive: "title", fromLabel: pageLabel() });
    else window.open(router.buildLocation({ to: "/notes", search: to }).href, "_blank", "noopener");
  };
}
