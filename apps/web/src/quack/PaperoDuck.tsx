import { defaultPaperoDuck, type Papero } from "@t3tools/contracts/quack/paperi";

import { duckImageUrl } from "~/duck/duckPrefs";
import { cn } from "~/lib/utils";

/** A Papero's face: the duck it picked, or the one its id draws. */
export function paperoDuckId(papero: Pick<Papero, "id" | "duck">): string {
  return papero.duck ?? defaultPaperoDuck(papero.id);
}

export function DuckImage({ duck, className }: { duck: string; className?: string }) {
  return (
    <img
      alt=""
      aria-hidden="true"
      draggable={false}
      src={duckImageUrl(duck)}
      className={cn("shrink-0 select-none rounded-md object-cover", className)}
    />
  );
}
