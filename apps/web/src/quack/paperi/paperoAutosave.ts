import { createAutosave } from "@t3tools/shared/paperoAutosave";
import { useEffect, useState } from "react";

export function useAutosave<T>(value: T | null, write: (value: T) => Promise<void>) {
  const [autosave] = useState(() => createAutosave(value, write));
  // Runs before the caller's scheduling effects, so a scheduled save sees this render's form.
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- hands this render's form to the timer-driven saver
  useEffect(() => autosave.update(value, write));
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- saves a pending change when the page closes
  useEffect(
    () => () => {
      void autosave.flush();
    },
    [autosave],
  );
  return autosave;
}
