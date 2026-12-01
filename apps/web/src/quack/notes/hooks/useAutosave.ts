// Adapted from Alek Notes, src/hooks/useAutosave.ts
import { useEffect, useLayoutEffect, useRef } from "react";

/**
 * Debounced autosave. flush() writes now (before a rename), cancel() drops the pending change
 * (after a delete, so the note is not recreated).
 */
export function useAutosave(save: (body: string) => Promise<unknown>, delay = 500) {
  const pending = useRef<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const saveRef = useRef(save);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- keeps the timer's callback on the latest save function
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
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the unmount flush below must call the latest flush
  useLayoutEffect(() => {
    flushRef.current = flush;
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- leaving the page must never lose the last keystrokes
  useEffect(() => () => void flushRef.current(), []);

  return {
    flush,
    schedule: (body: string) => {
      pending.current = body;
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void flushRef.current(), delay);
    },
    /** A change is waiting for its save. */
    isPending: () => pending.current !== null,
    cancel: () => {
      window.clearTimeout(timer.current);
      pending.current = null;
    },
  };
}
