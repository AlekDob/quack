import { useGT } from "gt-react";

const SIZE = 48;
const STROKE = 4;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** Done / total tasks of the project as a ring, like a Linear project's progress. */
export function ProjectTaskRing(props: { readonly done: number; readonly total: number }) {
  const gt = useGT();
  const offset = CIRCUMFERENCE * (1 - props.done / props.total);
  return (
    <div
      role="img"
      aria-label={gt`${{ done: props.done }} of ${{ total: props.total }} tasks`}
      className="flex shrink-0 flex-col items-center gap-1"
    >
      <div className="relative size-12">
        <svg aria-hidden viewBox={`0 0 ${SIZE} ${SIZE}`} className="size-12 -rotate-90">
          <circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS}
            fill="none"
            strokeWidth={STROKE}
            className="stroke-muted-foreground/15"
          />
          <circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS}
            fill="none"
            strokeWidth={STROKE}
            strokeLinecap="round"
            strokeDasharray={CIRCUMFERENCE}
            strokeDashoffset={offset}
            className="stroke-success transition-all duration-700 ease-out"
          />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center font-medium text-foreground text-xs tabular-nums">
          {`${props.done}/${props.total}`}
        </span>
      </div>
      <span className="text-muted-foreground text-xs">{gt`tasks`}</span>
    </div>
  );
}
