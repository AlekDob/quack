import {
  type ContextWindowSnapshot,
  deriveContextBreakdown,
  deriveContextWindowGauge,
  formatContextWindowTokens,
} from "@t3tools/client-runtime/state/context-window";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { useGT } from "gt-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";
import Animated, { FadeIn, FadeOut, ReduceMotion } from "react-native-reanimated";

import { AppText as Text } from "../../components/ui/AppText";
import { useThreadContextWindow } from "../../state/use-thread-detail";
import { AutoCompactTick, ContextBreakdownList, ContextBreakdownTrack } from "./ContextBreakdown";

const FILL_TONE_CLASS = {
  error: "bg-danger",
  warning: "bg-warning",
  normal: "bg-primary",
} as const;

/**
 * A thin gauge on the composer's bottom edge. Tapping it toggles a details row above it.
 * Its own component so usage reports re-render only the bar, not the composer.
 */
export function ComposerContextBar(props: { readonly threadRef: ScopedThreadRef }) {
  const gt = useGT();
  const usage = useThreadContextWindow(props.threadRef);
  const [open, setOpen] = useState(false);
  const gauge = usage ? deriveContextWindowGauge(usage) : null;
  return (
    <>
      {open ? (
        <Animated.View
          entering={FadeIn.duration(160).reduceMotion(ReduceMotion.System)}
          exiting={FadeOut.duration(120).reduceMotion(ReduceMotion.System)}
          className="gap-2 px-4 pb-3 pt-1"
        >
          <ContextBarDetails usage={usage} used={gauge?.used ?? null} tick={gauge?.tick ?? null} />
        </Animated.View>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={
          gauge?.used != null ? gt`Context: ${{ used: gauge.used }}% used` : gt`Context window`
        }
        hitSlop={{ top: 4, bottom: 8 }}
        onPress={() => setOpen((current) => !current)}
        className="absolute inset-x-5 bottom-0 h-1 justify-end"
      >
        <View className="relative h-0.5 rounded-full bg-border">
          <View className="absolute inset-0 overflow-hidden rounded-full">
            <View
              className={`h-full rounded-full ${FILL_TONE_CLASS[gauge?.tone ?? "normal"]}`}
              style={{ width: `${gauge?.used ?? 0}%` }}
            />
          </View>
          <AutoCompactTick tick={gauge?.tick ?? null} />
        </View>
      </Pressable>
    </>
  );
}

function ContextBarDetails(props: {
  readonly usage: ContextWindowSnapshot | null;
  readonly used: number | null;
  readonly tick: number | null;
}) {
  const gt = useGT();
  if (props.usage === null) {
    return (
      <Text className="text-xs text-foreground-muted">{gt`No context usage reported yet.`}</Text>
    );
  }
  const usedTokens = formatContextWindowTokens(props.usage.usedTokens);
  const maxTokens = props.usage.maxTokens ?? null;
  const threshold = props.usage.autoCompactThreshold;
  const breakdown = deriveContextBreakdown(props.usage.contextCategories);
  return (
    <>
      <View className="flex-row items-baseline justify-between gap-3">
        <Text className="text-xs font-medium text-foreground tabular-nums">
          {maxTokens !== null
            ? gt`${{ used: usedTokens }} / ${{ max: formatContextWindowTokens(maxTokens) }} tokens`
            : gt`${{ usedTokens }} tokens used`}
        </Text>
        {props.used !== null ? (
          <Text className="text-xs text-foreground-muted tabular-nums">{`${props.used}%`}</Text>
        ) : null}
      </View>
      <ContextBreakdownTrack rows={breakdown} used={props.used} tick={props.tick} />
      {breakdown ? <ContextBreakdownList rows={breakdown} /> : null}
      <Text className="text-xs text-foreground-muted">
        {threshold != null && threshold > 0
          ? gt`Compacts automatically at about ${{ tokens: formatContextWindowTokens(threshold) }} tokens.`
          : gt`Context compacts automatically when needed.`}
      </Text>
    </>
  );
}
