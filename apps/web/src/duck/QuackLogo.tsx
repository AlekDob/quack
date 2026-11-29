import darkMarkUrl from "./quack-mark-dark.png";
import lightMarkUrl from "./quack-mark-light.png";

/** The Quack duck next to the wordmark: raster masters (the orange beak stays orange), swapped per theme. */
export function QuackLogo() {
  return (
    <span aria-hidden="true" className="relative z-10 inline-grid size-[18px] shrink-0">
      <img
        src={lightMarkUrl}
        alt=""
        draggable={false}
        className="size-full object-contain dark:hidden"
      />
      <img
        src={darkMarkUrl}
        alt=""
        draggable={false}
        className="hidden size-full object-contain dark:block"
      />
    </span>
  );
}
