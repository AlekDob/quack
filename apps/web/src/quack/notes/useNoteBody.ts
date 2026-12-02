// Ported from Alek Notes (useNoteBody.ts, useAutosave.ts): the text of a note being edited, saved
// 500 ms after the last keystroke. The note page and every journal day share it.
import { useGT } from "gt-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { parseFrontmatter, withContent } from "./lib/frontmatter";
import { useNotesContext } from "./notesContext";

const SAVE_DELAY_MS = 500;

export function useNoteBody(path: string, initialBody: string) {
  const gt = useGT();
  const { actions } = useNotesContext();
  const [body, setBody] = useState(initialBody);
  const [status, setStatus] = useState("");
  // The latest body for callbacks that run before React re-renders (blur, rename).
  const bodyRef = useRef(body);
  const autosave = useAutosave(async (next) => {
    const saved = await actions.save(path, next);
    setStatus(saved ? gt("Saved") : gt("Not saved. Your text is still here."));
  });

  function update(next: string) {
    bodyRef.current = next;
    setBody(next);
    setStatus("…");
    autosave.schedule(next);
  }

  /** Replaces the content and keeps the frontmatter as it is. */
  const updateContent = (content: string) => update(withContent(bodyRef.current, content));

  return { body, content: parseFrontmatter(body).content, status, autosave, update, updateContent };
}

/** flush() writes now (before a rename), cancel() drops the pending write (after a delete). */
function useAutosave(save: (body: string) => Promise<void>) {
  const pending = useRef<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const saveRef = useRef(save);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- keeps the latest save callback for the timer
  useLayoutEffect(() => {
    saveRef.current = save;
  });
  const flush = async () => {
    window.clearTimeout(timer.current);
    const body = pending.current;
    pending.current = null;
    if (body !== null) await saveRef.current(body);
  };
  const flushRef = useRef(flush);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- leaving the page must never lose the last keystrokes
  useEffect(() => () => void flushRef.current(), []);
  return {
    flush,
    schedule(body: string) {
      pending.current = body;
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void flush(), SAVE_DELAY_MS);
    },
    cancel() {
      window.clearTimeout(timer.current);
      pending.current = null;
    },
  };
}
