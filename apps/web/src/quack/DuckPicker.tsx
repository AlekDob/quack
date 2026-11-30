import { useGT } from "gt-react";

import { DUCK_IDS } from "~/duck/duckPrefs";
import { cn } from "~/lib/utils";
import { DuckImage } from "./PaperoDuck";

/** Every shipped duck as a grid; the chosen one is ringed. */
export function DuckPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (duck: string) => void;
}) {
  const gt = useGT();
  return (
    <div role="radiogroup" aria-label={gt("Duck")} className="flex flex-wrap gap-1.5">
      {DUCK_IDS.map((duck) => (
        <button
          key={duck}
          type="button"
          role="radio"
          aria-checked={duck === value}
          aria-label={duck}
          onClick={() => onChange(duck)}
          className={cn(
            "rounded-lg p-0.5 ring-2 ring-transparent hover:ring-border",
            duck === value && "ring-primary hover:ring-primary",
          )}
        >
          <DuckImage duck={duck} className="size-10" />
        </button>
      ))}
    </div>
  );
}
