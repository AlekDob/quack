// Adapted from Alek Notes, src/components/BlockInput.tsx (without the #tag popup)
import { useGT } from "gt-react";
import { useLayoutEffect, useRef, type KeyboardEvent } from "react";

import type { Block } from "../lib/blocks.ts";

interface Props {
  readonly block: Block;
  /** Caret position to restore when the block gets focus. */
  readonly focus: number | null;
  readonly onText: (text: string) => void;
  readonly onKey: (event: KeyboardEvent<HTMLTextAreaElement>) => void;
  readonly onBlur: () => void;
}

/** An auto-growing textarea that takes the caret where the keyboard or click left it. */
export function BlockInput({ block, focus, onText, onKey, onBlur }: Props) {
  const gt = useGT();
  const ref = useRef<HTMLTextAreaElement>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- moves DOM focus and caret into the textarea when this block takes focus
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || focus === null) return;
    element.focus();
    element.setSelectionRange(focus, focus);
    // Only on focus changes: re-running on every keystroke would jump the caret.
  }, [focus]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- grows the textarea's DOM height to its text after every render
  useLayoutEffect(() => {
    const element = ref.current;
    if (element) element.style.height = `${element.scrollHeight}px`;
  });
  return (
    <textarea
      ref={ref}
      data-n="block-input"
      rows={1}
      value={block.text}
      aria-label={gt("Block text")}
      onChange={(event) => onText(event.target.value)}
      onKeyDown={onKey}
      onBlur={onBlur}
    />
  );
}
