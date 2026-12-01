// Adapted from Alek Notes, src/components/BlockInput.tsx
import { useGT } from "gt-react";
import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";

import type { Block } from "../lib/blocks.ts";
import { applyTag, collectTags, tagOptions, tagQuery, type TagQuery } from "../lib/tags.ts";
import { useNotes } from "./NotesContext.ts";
import { TagMenu } from "./TagMenu.tsx";

interface Props {
  readonly block: Block;
  /** Every block of the open note: its #tags feed the popup (the vault index has no bodies). */
  readonly blocks: readonly Block[];
  /** Caret position to restore when the block gets focus. */
  readonly focus: number | null;
  readonly onText: (text: string) => void;
  readonly onKey: (event: KeyboardEvent<HTMLTextAreaElement>) => void;
  readonly onBlur: () => void;
}

/** An auto-growing textarea that takes the caret where the keyboard or click left it, with the #tag popup. */
export function BlockInput({ block, blocks, focus, onText, onKey, onBlur }: Props) {
  const gt = useGT();
  const ref = useRef<HTMLTextAreaElement>(null);
  // Caret to put back after a tag rewrites the text (React would leave it at the end).
  const caret = useRef<number | null>(null);
  const tags = useTagMenu(blocks, (text, at) => {
    caret.current = at;
    onText(text);
  });
  const listId = useId();
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- moves DOM focus and caret into the textarea when this block takes focus
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || focus === null) return;
    element.focus();
    element.setSelectionRange(focus, focus);
    // Only on focus changes: re-running on every keystroke would jump the caret.
  }, [focus]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- grows the textarea's DOM height to its text and restores the caret after a tag rewrite
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    element.style.height = `${element.scrollHeight}px`;
    if (caret.current !== null) element.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  });
  return (
    <>
      <textarea
        ref={ref}
        data-n="block-input"
        rows={1}
        value={block.text}
        aria-label={gt("Block text")}
        aria-autocomplete="list"
        aria-controls={tags.query ? listId : undefined}
        aria-activedescendant={tags.query ? `${listId}-${tags.active}` : undefined}
        onChange={(event) => {
          onText(event.target.value);
          tags.sync(event.target);
        }}
        onSelect={(event) => tags.sync(event.currentTarget)}
        onKeyDown={(event) => {
          if (tags.onKey(event)) event.preventDefault();
          else onKey(event);
        }}
        onBlur={onBlur}
      />
      {tags.query && (
        <TagMenu
          id={listId}
          query={tags.query.query}
          options={tags.options}
          active={tags.active}
          onHover={tags.setActive}
          onPick={(i, inline) => {
            if (ref.current) tags.pick(ref.current, i, inline);
          }}
        />
      )}
    </>
  );
}

// Popup aperto finché il caret è subito dopo un "#parola"; Invio mette il tag in fondo, ⌘/Ctrl+Invio in linea.
function useTagMenu(blocks: readonly Block[], apply: (text: string, caret: number) => void) {
  const { vault } = useNotes();
  const [query, setQuery] = useState<TagQuery | null>(null);
  const [active, setActive] = useState(0);
  // Scanning only while the popup is open.
  const options = query
    ? tagOptions(
        collectTags(
          blocks.map((block) => block.text),
          vault.notes.flatMap((note) => note.topics),
        ),
        query.query,
      )
    : [];

  function sync(element: HTMLTextAreaElement) {
    const next =
      element.selectionStart === element.selectionEnd
        ? tagQuery(element.value, element.selectionStart)
        : null;
    if (next?.query !== query?.query || next?.start !== query?.start) setActive(0);
    setQuery(next);
  }
  function pick(element: HTMLTextAreaElement, i: number, inline: boolean) {
    const option = options[i];
    if (!option || !query) return;
    setQuery(null);
    const next = applyTag(element.value, query, element.selectionStart, option.tag, inline);
    apply(next.text, next.caret);
  }
  /** True when the popup used the key, so the outliner keys (Enter splits) must not run. */
  function onKey(event: KeyboardEvent<HTMLTextAreaElement>): boolean {
    if (!query || event.nativeEvent.isComposing) return false;
    const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
    if (event.key === "Escape") setQuery(null);
    else if (step && options.length > 0)
      setActive((current) => (current + step + options.length) % options.length);
    else if (event.key === "Enter" || event.key === "Tab")
      pick(event.currentTarget, active, event.key === "Enter" && (event.metaKey || event.ctrlKey));
    else return false;
    return true;
  }
  return { query, options, active, setActive, sync, pick, onKey };
}
