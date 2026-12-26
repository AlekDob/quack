import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { Papero } from "@t3tools/contracts/quack/paperi";
import { createAutosave } from "@t3tools/shared/paperoAutosave";
import { useEffect, useState } from "react";

import { quackEnvironment } from "../../../state/quack";
import { useAtomCommand } from "../../../state/use-atom-command";
import { paperoDuckId } from "./PaperoDuck";

function useAutosave<T>(value: T | null, write: (value: T) => Promise<void>) {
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

/** A rename made elsewhere shows here unless the field holds typing not saved yet. */
function useSyncedName(papero: Papero) {
  const [name, setName] = useState(papero.name);
  const [savedName, setSavedName] = useState(papero.name);
  if (papero.name !== savedName) {
    setSavedName(papero.name);
    if (name === savedName) setName(papero.name);
  }
  return [name, setName] as const;
}

/** Name, instructions and duck of a saved Papero, saved as they change. */
export function usePaperoAutosaveForm(environmentId: EnvironmentId, papero: Papero) {
  const update = useAtomCommand(quackEnvironment.updatePapero);
  const [name, setName] = useSyncedName(papero);
  const [instructions, setInstructions] = useState(papero.instructions);
  const [duck, setDuck] = useState(() => paperoDuckId(papero));
  const draft = name.trim() === "" ? null : { name: name.trim(), instructions, duck };
  const autosave = useAutosave(draft, async (input) => {
    const result = await update({ environmentId, input: { id: papero.id, ...input } });
    if (result._tag !== "Success") throw new Error("Papero not saved");
  });
  const textKey = JSON.stringify([name, instructions]);
  // Text saves after a pause in typing or when the field loses focus; a pick saves at once.
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- schedules the timer-driven save when the text changes
  useEffect(() => {
    autosave.schedule(800);
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- The key is the change that schedules a save.
  }, [autosave, textKey]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- saves a duck pick at once
  useEffect(() => {
    autosave.schedule(0);
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- The key is the change that schedules a save.
  }, [autosave, duck]);
  return {
    name,
    setName,
    instructions,
    setInstructions,
    duck,
    setDuck,
    saveNow: () => autosave.schedule(0),
    // A save that lands after removal would recreate the Papero.
    stop: autosave.stop,
    resume: autosave.resume,
  };
}
