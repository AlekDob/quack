// Adapted from Alek Notes, src/hooks/useZoomNav.ts
import { useLocation, useNavigate } from "@tanstack/react-router";

import { rememberSelection } from "../lib/navMemory.ts";
import type { NotesSearch } from "../lib/routes.ts";
import { zoomTransition, type ZoomDir } from "../lib/zoom.ts";

export interface NotesOrigin {
  /** Where a cross link was followed from: shown as "← from …", never as a parent. */
  readonly label: string | null;
  readonly target: NotesSearch;
  readonly idx: number;
}

export interface NotesNavState {
  readonly arrive?: string | undefined;
  readonly from?: NotesOrigin | undefined;
}

declare module "@tanstack/react-router" {
  interface HistoryState {
    quackNotesNav?: NotesNavState;
  }
}

interface ZoomOptions {
  readonly dir: ZoomDir;
  /** Element the user picked: it morphs into the next node's title. */
  readonly source?: Element | null | undefined;
  /** data-node id to highlight on arrival (zoom-out: the child we came from). */
  readonly arrive?: string | undefined;
  /** Cross link origin label; omit for real hierarchy moves. */
  readonly fromLabel?: string | null | undefined;
}

/** A history entry's identity, for the per-entry memory (scroll, picked node). */
export const historyKey = (state: { readonly __TSR_key?: string; readonly key?: string }) =>
  state.__TSR_key ?? state.key ?? "default";

/** navigate() with zoom transition, origin tracking and memory of the picked node. */
export function useZoomNav() {
  const navigate = useNavigate();
  const location = useLocation();
  return (to: NotesSearch, { dir, source, arrive, fromLabel }: ZoomOptions) => {
    const picked = source?.closest("[data-node]")?.getAttribute("data-node");
    if (picked) rememberSelection(historyKey(location.state), picked);
    const from =
      fromLabel === undefined
        ? undefined
        : {
            label: fromLabel,
            target: location.search as NotesSearch,
            idx: location.state.__TSR_index,
          };
    zoomTransition(dir, source ?? null, () =>
      navigate({
        to: "/notes",
        search: to,
        state: (prev) => ({ ...prev, quackNotesNav: { arrive, from } }),
      }),
    );
  };
}
