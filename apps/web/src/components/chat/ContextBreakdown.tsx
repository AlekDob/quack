import {
  CONTEXT_CATEGORY_COLORS,
  type ContextBreakdownRow,
} from "@t3tools/client-runtime/state/context-window";
import { useGT } from "gt-react";

import { formatContextWindowTokens } from "../../lib/contextWindow";
import { cn } from "../../lib/utils";

/** Marks where auto-compaction kicks in; null hides it. */
export function AutoCompactTick(props: { readonly tick: number | null }) {
  if (props.tick === null) return null;
  return (
    <span
      aria-hidden
      className="absolute -top-0.5 -bottom-0.5 w-px -translate-x-1/2 bg-foreground/60"
      style={{ left: `${props.tick}%` }}
    />
  );
}

function segmentClassName(row: ContextBreakdownRow): string | undefined {
  if (row.group === "free") return "bg-transparent";
  if (row.group === "buffer") return "bg-muted-foreground/30";
  return undefined;
}

function segmentColor(row: ContextBreakdownRow): string | undefined {
  return row.group === "free" || row.group === "buffer"
    ? undefined
    : CONTEXT_CATEGORY_COLORS[row.group];
}

/** The window as one bar: per-category segments when Claude reports them, else a plain fill. */
export function ContextBreakdownTrack(props: {
  readonly rows: ReadonlyArray<ContextBreakdownRow> | null;
  readonly used: number | null;
  readonly tick: number | null;
}) {
  return (
    <div className="relative h-2 w-full rounded-full bg-muted-foreground/15">
      <div className="absolute inset-0 flex overflow-hidden rounded-full">
        {props.rows ? (
          props.rows.map((row) => (
            <span
              key={row.key}
              className={cn("h-full", segmentClassName(row))}
              style={{ width: `${row.share}%`, backgroundColor: segmentColor(row) }}
            />
          ))
        ) : (
          <span className="h-full bg-primary" style={{ width: `${props.used ?? 0}%` }} />
        )}
      </div>
      <AutoCompactTick tick={props.tick} />
    </div>
  );
}

export function ContextBreakdownList(props: { readonly rows: ReadonlyArray<ContextBreakdownRow> }) {
  const label = useContextCategoryLabel();
  return (
    <ul className="grid grid-cols-[auto_1fr_auto_auto] items-center gap-x-2 gap-y-1">
      {props.rows.map((row) => (
        <li key={row.key} className="col-span-4 grid grid-cols-subgrid items-center">
          <span
            aria-hidden
            className={cn(
              "size-2 rounded-full",
              row.group === "free" && "border border-muted-foreground/50",
              segmentClassName(row),
            )}
            style={{ backgroundColor: segmentColor(row) }}
          />
          <span className="truncate text-foreground">{label(row)}</span>
          <span className="text-right text-muted-foreground tabular-nums">
            {formatContextWindowTokens(row.tokens)}
          </span>
          <span className="w-9 text-right text-muted-foreground tabular-nums">
            {`${row.share < 1 ? "<1" : Math.round(row.share)}%`}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Claude's row names are English; known ids get translated labels. */
function useContextCategoryLabel() {
  const gt = useGT();
  return (row: ContextBreakdownRow): string => {
    switch (row.id) {
      case "system_prompt":
        return gt`System prompt`;
      case "system_tools":
        return gt`System tools`;
      case "mcp_tools":
        return gt`MCP tools`;
      case "mcp_instructions":
        return gt`MCP instructions`;
      case "custom_agents":
        return gt`Custom agents`;
      case "memory_files":
        return gt`Memory files`;
      case "skills":
        return gt({ context: "context window category" })`Skills`;
      case "messages":
        return gt({ context: "context window category" })`Messages`;
      case "autocompact_buffer":
        return gt`Autocompact buffer`;
      case "compact_buffer":
        return gt`Compact buffer`;
      case "free_space":
        return gt`Free space`;
      default:
        return row.name;
    }
  };
}
