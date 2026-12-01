// Adapted from Alek Notes, src/hooks/useDismiss.ts
import { useEffect, useRef } from "react";

/** A dismissible popover: a tap outside or Esc closes it. Returns the ref for its wrapper. */
export function useDismiss<T extends HTMLElement>(open: boolean, close: () => void) {
  const ref = useRef<T>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- document pointer and key listeners while the popover is open
  useEffect(() => {
    if (!open) return;
    const onDown = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);
  return ref;
}
