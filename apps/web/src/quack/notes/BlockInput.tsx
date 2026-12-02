/* oxlint-disable shadcn/no-unknown-classes -- Alek Notes look lives in notes*.css: outliner surfaces, rendered markdown and pseudo-element dots Tailwind cannot express. */
// Ported from Alek Notes (BlockInput.tsx, TagMenu.tsx): the auto-growing textarea of the block being
// edited, with the #tag popup. Keys stay in the textarea, so the keyboard never closes on a phone.
import { useGT } from "gt-react";
import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";

import type { Block } from "./lib/blocks";
import {
  applyTag,
  collectTags,
  tagOptions,
  tagQuery,
  type TagOption,
  type TagQuery,
} from "./lib/tags";
import { PickerMenu, useMentionMenu, useWikiMenu } from "./PickerMenu";
import { useNotesContext } from "./notesContext";

interface Props {
  readonly block: Block;
  /** Caret to restore when the block gets focus. */
  readonly focus: number | null;
  readonly onText: (text: string) => void;
  readonly onKey: (e: KeyboardEvent<HTMLTextAreaElement>) => void;
  readonly onBlur: () => void;
}

export function BlockInput({ block, focus, onText, onKey, onBlur }: Props) {
  const gt = useGT();
  const ref = useRef<HTMLTextAreaElement>(null);
  // Caret to put back after a tag rewrites the text (React would leave it at the end).
  const caret = useRef<number | null>(null);
  const applyPicked = (text: string, at: number) => {
    caret.current = at;
    onText(text);
  };
  const tags = useTagMenu(applyPicked);
  const mentions = useMentionMenu(applyPicked);
  const links = useWikiMenu(applyPicked);
  // "#", "@" and "[[" never both sit right before the caret, so at most one popup is open.
  const open = tags.query ? tags : mentions.query ? mentions : links.query ? links : null;
  const syncAll = (el: HTMLTextAreaElement) => {
    tags.sync(el);
    mentions.sync(el);
    links.sync(el);
  };
  const listId = useId();
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- focuses the textarea and puts the caret back on focus changes only
  useLayoutEffect(() => {
    if (!ref.current || focus === null) return;
    ref.current.focus();
    ref.current.setSelectionRange(focus, focus);
  }, [focus]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- grows the textarea to its text and restores the caret after a tag
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = `${el.scrollHeight}px`;
    if (caret.current !== null) el.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  });
  return (
    <>
      <textarea
        ref={ref}
        className="block-input"
        rows={1}
        value={block.text}
        aria-label={gt`Block text`}
        aria-autocomplete="list"
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? `${listId}-${open.active}` : undefined}
        onChange={(e) => {
          onText(e.target.value);
          syncAll(e.target);
        }}
        onSelect={(e) => syncAll(e.currentTarget)}
        onKeyDown={(e) => {
          if (tags.onKey(e) || mentions.onKey(e) || links.onKey(e)) e.preventDefault();
          else onKey(e);
        }}
        onBlur={onBlur}
      />
      {tags.query ? (
        <TagMenu
          id={listId}
          query={tags.query.query}
          options={tags.options}
          active={tags.active}
          onHover={tags.setActive}
          onPick={(i, inline) => ref.current && tags.pick(ref.current, i, inline)}
        />
      ) : null}
      {mentions.query ? (
        <PickerMenu
          id={listId}
          label={gt`Mentions`}
          empty={gt`No project or agent with this name.`}
          rows={mentions.rows}
          active={mentions.active}
          onHover={mentions.setActive}
          onPick={(i) => ref.current && mentions.pick(ref.current, i)}
        />
      ) : null}
      {links.query ? (
        <PickerMenu
          id={listId}
          label={gt`Notes`}
          empty={gt`Type a title to link a note.`}
          rows={links.rows}
          active={links.active}
          onHover={links.setActive}
          onPick={(i) => ref.current && links.pick(ref.current, i)}
        />
      ) : null}
    </>
  );
}

/** Open while the caret sits right after "#word"; Enter puts the tag at the end, Cmd/Ctrl+Enter inline. */
function useTagMenu(apply: (text: string, caret: number) => void) {
  const { notes } = useNotesContext();
  const [query, setQuery] = useState<TagQuery | null>(null);
  const [active, setActive] = useState(0);
  const options = query ? tagOptions(collectTags(notes.map((n) => n.tags)), query.query) : [];
  function sync(el: HTMLTextAreaElement) {
    const next =
      el.selectionStart === el.selectionEnd ? tagQuery(el.value, el.selectionStart) : null;
    if (next?.query !== query?.query || next?.start !== query?.start) setActive(0);
    setQuery(next);
  }
  function pick(el: HTMLTextAreaElement, i: number, inline: boolean) {
    const option = options[i];
    if (!option || !query) return;
    setQuery(null);
    const next = applyTag(el.value, query, el.selectionStart, option.tag, inline);
    apply(next.text, next.caret);
  }
  /** True when the popup used the key, so the outliner keys (Enter splits) must not run. */
  function onKey(e: KeyboardEvent<HTMLTextAreaElement>): boolean {
    if (!query || e.nativeEvent.isComposing) return false;
    const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (e.key === "Escape") setQuery(null);
    else if (step && options.length) setActive((a) => (a + step + options.length) % options.length);
    else if (e.key === "Enter" || e.key === "Tab") {
      pick(e.currentTarget, active, e.key === "Enter" && (e.metaKey || e.ctrlKey));
    } else return false;
    return true;
  }
  return { query, options, active, setActive, sync, pick, onKey };
}

const MOD = typeof navigator !== "undefined" && /Mac|iP/.test(navigator.platform) ? "⌘" : "Ctrl";
// mousedown would blur the textarea and close the editor before the click lands.
const keepFocus = (e: { preventDefault: () => void }) => e.preventDefault();

function TagMenu(props: {
  readonly id: string;
  readonly query: string;
  readonly options: readonly TagOption[];
  readonly active: number;
  readonly onHover: (i: number) => void;
  readonly onPick: (i: number, inline: boolean) => void;
}) {
  const gt = useGT();
  return (
    <div className="popover tag-menu" onMouseDown={keepFocus}>
      <div id={props.id} role="listbox" aria-label={gt`Tags`}>
        {props.options.map((option, i) => (
          <div
            key={`${option.isNew}-${option.tag}`}
            id={`${props.id}-${i}`}
            role="option"
            tabIndex={-1}
            aria-selected={i === props.active}
            className="tag-option"
            onMouseEnter={() => props.onHover(i)}
            onClick={(e) => props.onPick(i, e.metaKey || e.ctrlKey)}
          >
            {option.isNew ? (
              gt`New tag ${{ tag: option.tag }}`
            ) : (
              <Highlight text={option.tag} query={props.query} />
            )}
          </div>
        ))}
      </div>
      <p className="tag-hint">
        <kbd>{MOD}</kbd>
        <kbd>↵</kbd>
        <span>{gt`to show this tag inline instead of at the end of this node.`}</span>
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
