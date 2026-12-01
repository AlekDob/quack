// Adapted from Alek Notes, src/components/NoteMenu.tsx
import { useGT } from "gt-react";
import { useState } from "react";

import { useDismiss } from "../hooks/useDismiss.ts";
import { Icon } from "./Icon.tsx";

interface Props {
  readonly mode: "blocks" | "markdown";
  readonly detailsOpen: boolean;
  readonly onDetails: () => void;
  readonly onMode: () => void;
  readonly onDelete: () => void;
}

/**
 * The note's secondary actions behind one "⋯" button, so the sheet stays clean. A simple
 * disclosure (not role="menu"): normal buttons, Tab to move, Esc to close.
 */
export function NoteMenu({ mode, detailsOpen, onDetails, onMode, onDelete }: Props) {
  const gt = useGT();
  const [open, setOpen] = useState(false);
  const ref = useDismiss<HTMLDivElement>(open, () => setOpen(false));
  const run = (action: () => void) => () => {
    setOpen(false);
    action();
  };
  return (
    <div data-n="note-menu" ref={ref}>
      <button
        type="button"
        data-n="icon-btn"
        aria-label={gt("More actions")}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Icon name="more" />
      </button>
      {open && (
        <div data-n="popover">
          <button type="button" onClick={run(onDetails)}>
            {detailsOpen
              ? gt("Hide details")
              : gt("Details", { $context: "a note's properties panel" })}
          </button>
          <button type="button" onClick={run(onMode)}>
            {mode === "blocks" ? gt("Edit as Markdown") : gt("Back to blocks")}
          </button>
          <button type="button" data-n="danger" onClick={run(onDelete)}>
            {gt("Delete", { $context: "deletes a note" })}
          </button>
        </div>
      )}
    </div>
  );
}
