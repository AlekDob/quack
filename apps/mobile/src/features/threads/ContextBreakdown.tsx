import {
  CONTEXT_CATEGORY_COLORS,
  type ContextBreakdownRow,
  formatContextWindowTokens,
} from "@t3tools/client-runtime/state/context-window";
import { useGT } from "gt-react-native";
import { View } from "react-native";

import { AppText as Text } from "../../components/ui/AppText";

/** Marks where auto-compaction kicks in; null hides it. */
export function AutoCompactTick(props: { readonly tick: number | null }) {
  if (props.tick === null) return null;
  return (
    <View
      className="absolute -top-0.5 -bottom-0.5 w-px bg-foreground-muted"
      style={{ left: `${props.tick}%` }}
    />
  );
}

function segmentClassName(row: ContextBreakdownRow): string {
  if (row.group === "free") return "";
  if (row.group === "buffer") return "bg-foreground-muted opacity-40";
  return "";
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
    <View className="relative h-1.5 rounded-full bg-border">
      <View className="absolute inset-0 flex-row overflow-hidden rounded-full">
        {props.rows ? (
          props.rows.map((row) => (
            <View
              key={row.key}
              className={`h-full ${segmentClassName(row)}`}
              style={{ width: `${row.share}%`, backgroundColor: segmentColor(row) }}
            />
          ))
        ) : (
          <View className="h-full bg-primary" style={{ width: `${props.used ?? 0}%` }} />
        )}
      </View>
      <AutoCompactTick tick={props.tick} />
    </View>
  );
}

export function ContextBreakdownList(props: { readonly rows: ReadonlyArray<ContextBreakdownRow> }) {
  const label = useContextCategoryLabel();
  return (
    <View className="gap-1">
      {props.rows.map((row) => (
        <View key={row.key} className="flex-row items-center gap-2">
          <View
            className={`size-2 rounded-full ${row.group === "free" ? "border border-foreground-muted" : segmentClassName(row)}`}
            style={{ backgroundColor: segmentColor(row) }}
          />
          <Text className="min-w-0 flex-1 text-xs text-foreground" numberOfLines={1}>
            {label(row)}
          </Text>
          <Text className="text-xs text-foreground-muted tabular-nums">
            {formatContextWindowTokens(row.tokens)}
          </Text>
          <Text className="w-9 text-right text-xs text-foreground-muted tabular-nums">
            {`${row.share < 1 ? "<1" : Math.round(row.share)}%`}
          </Text>
        </View>
      ))}
    </View>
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
