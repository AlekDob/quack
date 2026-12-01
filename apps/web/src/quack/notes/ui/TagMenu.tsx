// Adapted from Alek Notes, src/components/TagMenu.tsx
import { useGT } from "gt-react";

import type { TagOption } from "../lib/tags.ts";

interface Props {
  readonly id: string;
  readonly query: string;
  readonly options: readonly TagOption[];
  readonly active: number;
  readonly onHover: (i: number) => void;
  readonly onPick: (i: number, inline: boolean) => void;
}

const MOD = typeof navigator !== "undefined" && /Mac|iP/.test(navigator.platform) ? "⌘" : "Ctrl";
// mousedown would blur the textarea and close the editor before the click lands.
const keepFocus = (event: { preventDefault: () => void }) => event.preventDefault();

/** Suggestions for the #tag being typed. Keys live in BlockInput: the textarea keeps focus. */
export function TagMenu({ id, query, options, active, onHover, onPick }: Props) {
  const gt = useGT();
  return (
    <div data-n="popover tag-menu" onMouseDown={keepFocus}>
      <div id={id} role="listbox" aria-label={gt("Tag")}>
        {options.map((option, i) => (
          <div
            key={`${option.isNew}-${option.tag}`}
            id={`${id}-${i}`}
            role="option"
            aria-selected={i === active}
            data-n="tag-option"
            onMouseEnter={() => onHover(i)}
            onClick={(event) => onPick(i, event.metaKey || event.ctrlKey)}
          >
            {option.isNew ? (
              gt("New tag {tag}", { tag: option.tag })
            ) : (
              <Highlight text={option.tag} query={query} />
            )}
          </div>
        ))}
      </div>
      <p data-n="tag-hint">
        <kbd>{MOD}</kbd>
        <kbd>↵</kbd>
        <span>{gt("to show this tag inline instead of at the end of this node.")}</span>
      </p>
    </div>
  );
}

function Highlight({ text, query }: { readonly text: string; readonly query: string }) {
  const at = query ? text.toLowerCase().indexOf(query.toLowerCase()) : -1;
  if (at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <mark>{text.slice(at, at + query.length)}</mark>
      {text.slice(at + query.length)}
    </>
  );
}
