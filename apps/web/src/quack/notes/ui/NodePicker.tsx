// Adapted from Alek Notes, src/components/NodePicker.tsx
import { useGT } from "gt-react";
import { useState } from "react";

import { useDismiss } from "../hooks/useDismiss.ts";
import { dotProps, nodeStyle } from "../lib/nodeType.ts";
import { TYPE_PRIORITY, type Supertag } from "../lib/records.ts";
import { PALETTE } from "../lib/typeColors.ts";
import { NodeDot } from "./NodeDot.tsx";
import { useNotes } from "./NotesContext.ts";

interface Props {
  readonly type: Supertag | null;
  /** Whose type changes: this note or this block. */
  readonly target: "note" | "block";
  readonly onType: (type: Supertag | null) => void;
}

/**
 * The open node's big dot: tapping it picks the type of THIS node and the colour of the TYPE
 * (all its nodes). Two sections with explicit titles, no ambiguity.
 */
export function NodePicker({ type, target, onType }: Props) {
  const gt = useGT();
  const [open, setOpen] = useState(false);
  const ref = useDismiss<HTMLDivElement>(open, () => setOpen(false));
  const style = nodeStyle(type);
  const name = style.label ?? gt("No type", { $context: "a note or block without a supertag" });
  return (
    <div data-n="node-pick" ref={ref}>
      <button
        type="button"
        data-n="node-pick-btn"
        aria-expanded={open}
        aria-label={gt("Type and colour: {name}", { name })}
        onClick={() => setOpen(!open)}
      >
        <NodeDot type={type} decorative />
      </button>
      {open && (
        <div data-n="popover node-popover" role="group" aria-label={gt("Type and colour")}>
          <TypeChoice type={type} target={target} onType={onType} />
          {type ? (
            <ColorChoice type={type} />
          ) : (
            <p data-n="pick-hint">{gt("Pick a type to give it a colour.")}</p>
          )}
        </div>
      )}
    </div>
  );
}

function TypeChoice({ type, target, onType }: Props) {
  const gt = useGT();
  return (
    <>
      <div data-n="pick-label">
        {target === "note" ? gt("Type of this note") : gt("Type of this block")}
      </div>
      <div data-n="pick-types">
        {[null, ...TYPE_PRIORITY].map((option) => (
          <button
            key={option ?? "none"}
            type="button"
            aria-pressed={option === type}
            onClick={() => onType(option)}
          >
            <NodeDot type={option} decorative />
            {option ?? gt("None", { $context: "no supertag for a note" })}
          </button>
        ))}
      </div>
    </>
  );
}

function ColorChoice({ type }: { readonly type: Supertag }) {
  const gt = useGT();
  const { typeColors, setTypeColor } = useNotes();
  const current = typeColors[type] ?? nodeStyle(type).base;
  return (
    <>
      <div data-n="pick-label">{gt("Colour of every #{type}", { type })}</div>
      <div data-n="pick-swatches">
        {PALETTE.map((hex) => (
          <button
            key={hex}
            type="button"
            data-n="swatch"
            aria-label={hex}
            aria-pressed={hex === current}
            onClick={() => setTypeColor(type, hex)}
            {...dotProps({ ...nodeStyle(type), color: hex })}
          />
        ))}
      </div>
      <p data-n="pick-hint">
        {gt("Changes every #{type} node, not just this one.", { type })}{" "}
        <button type="button" data-n="btn-text" onClick={() => setTypeColor(type, null)}>
          {gt("Default colour")}
        </button>
      </p>
    </>
  );
}
