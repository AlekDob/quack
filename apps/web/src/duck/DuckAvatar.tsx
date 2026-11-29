import { cn } from "~/lib/utils";
import { duckImageUrl, useDuckPrefs } from "./duckPrefs";

const SIZES = {
  preview: "size-56 rounded-xl",
  hero: "size-30 rounded-xl",
} as const;

export type DuckAvatarSize = keyof typeof SIZES;

/** The duck the person picked, as a plain image. */
export function DuckAvatar({ size, className }: { size: DuckAvatarSize; className?: string }) {
  const [prefs] = useDuckPrefs();
  return (
    <img
      alt=""
      aria-hidden="true"
      draggable={false}
      src={duckImageUrl(prefs.duck)}
      className={cn("shrink-0 select-none object-cover", SIZES[size], className)}
    />
  );
}
