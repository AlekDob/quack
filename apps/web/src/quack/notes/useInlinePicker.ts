// A popup that opens while the caret sits after a trigger ("@word", "[[title") and swaps the typed
// query for the picked option. Shared by the @mention and [[link]] menus; arrows move, Enter/Tab pick.
import { useState, type KeyboardEvent } from "react";

export interface InlineQuery {
  /** Index of the trigger in the text. */
  readonly start: number;
  /** What follows the trigger up to the caret (may be empty). */
  readonly query: string;
}

export interface InlinePickerConfig<O> {
  readonly find: (text: string, caret: number) => InlineQuery | null;
  readonly options: (query: string) => O[];
  readonly apply: (
    text: string,
    query: InlineQuery,
    caret: number,
    option: O,
  ) => { readonly text: string; readonly caret: number };
  readonly onApply: (text: string, caret: number) => void;
}

export function useInlinePicker<O>(config: InlinePickerConfig<O>) {
  const [query, setQuery] = useState<InlineQuery | null>(null);
  const [active, setActive] = useState(0);
  const options = query ? config.options(query.query) : [];
  function sync(el: HTMLTextAreaElement) {
    const next =
      el.selectionStart === el.selectionEnd ? config.find(el.value, el.selectionStart) : null;
    if (next?.query !== query?.query || next?.start !== query?.start) setActive(0);
    setQuery(next);
  }
  function pick(el: HTMLTextAreaElement, i: number) {
    const option = options[i];
    if (!option || !query) return;
    setQuery(null);
    const next = config.apply(el.value, query, el.selectionStart, option);
    config.onApply(next.text, next.caret);
  }
  /** True when the popup used the key, so the outliner keys (Enter splits) must not run. */
  function onKey(e: KeyboardEvent<HTMLTextAreaElement>): boolean {
    if (!query || e.nativeEvent.isComposing) return false;
    const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (e.key === "Escape") setQuery(null);
    else if (step && options.length) setActive((a) => (a + step + options.length) % options.length);
    else if ((e.key === "Enter" || e.key === "Tab") && options.length)
      pick(e.currentTarget, active);
    else return false;
    return true;
  }
  return { query, options, active, setActive, sync, pick, onKey };
}
