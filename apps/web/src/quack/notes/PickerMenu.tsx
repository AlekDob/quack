/* oxlint-disable shadcn/no-unknown-classes -- Alek Notes look lives in notes*.css, shared with the #tag popup. */
// The "@" (Paperi, projects) and "[[" (notes) popups of the block being edited.
import { useGT } from "gt-react";

import { applyMention, mentionOptions, mentionQuery } from "./lib/mentions";
import { applyWiki, wikiOptions, wikiQuery } from "./lib/wikiSuggest";
import { useNotesContext } from "./notesContext";
import { useInlinePicker } from "./useInlinePicker";
import { useMentionOptions } from "./useMentions";

type Apply = (text: string, caret: number) => void;

export interface PickerRow {
  readonly key: string;
  readonly label: string;
  readonly detail: string;
}

export function useMentionMenu(onApply: Apply) {
  const all = useMentionOptions();
  const picker = useInlinePicker({
    find: mentionQuery,
    options: (query) => mentionOptions(all, query),
    apply: applyMention,
    onApply,
  });
  const rows = picker.options.map((o) => ({
    key: `${o.ref.kind}-${o.label}-${o.detail}`,
    label: o.label,
    detail: o.detail,
  }));
  return { ...picker, rows };
}

export function useWikiMenu(onApply: Apply) {
  const gt = useGT();
  const { notes } = useNotesContext();
  const picker = useInlinePicker({
    find: wikiQuery,
    options: (query) =>
      wikiOptions(
        notes.map((note) => note.title),
        query,
      ),
    apply: applyWiki,
    onApply,
  });
  const rows = picker.options.map((o) => ({
    key: `${o.isNew}-${o.title}`,
    label: o.title,
    detail: o.isNew ? gt`New note` : "",
  }));
  return { ...picker, rows };
}

// mousedown would blur the textarea and close the editor before the click lands.
const keepFocus = (e: { preventDefault: () => void }) => e.preventDefault();

export function PickerMenu(props: {
  readonly id: string;
  readonly label: string;
  readonly empty: string;
  readonly rows: readonly PickerRow[];
  readonly active: number;
  readonly onHover: (i: number) => void;
  readonly onPick: (i: number) => void;
}) {
  return (
    <div className="popover tag-menu" onMouseDown={keepFocus}>
      <div id={props.id} role="listbox" aria-label={props.label}>
        {props.rows.length === 0 ? <p className="tag-hint">{props.empty}</p> : null}
        {props.rows.map((row, i) => (
          <div
            key={row.key}
            id={`${props.id}-${i}`}
            role="option"
            tabIndex={-1}
            aria-selected={i === props.active}
            className="tag-option picker-option"
            onMouseEnter={() => props.onHover(i)}
            onClick={() => props.onPick(i)}
          >
            <span>{row.label}</span>
            {row.detail ? <span className="picker-detail">{row.detail}</span> : null}
          </div>
        ))}
      </div>
    </div>
  );
}
