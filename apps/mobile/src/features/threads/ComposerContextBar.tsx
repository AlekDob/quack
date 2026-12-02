import {
  type ContextWindowSnapshot,
  deriveContextWindowGauge,
  formatContextWindowTokens,
} from "@t3tools/client-runtime/state/context-window";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { useGT } from "gt-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";
import Animated, { FadeIn, FadeOut, ReduceMotion } from "react-native-reanimated";

import { AppText as Text } from "../../components/ui/AppText";
import { useThreadContextWindow } from "../../state/use-thread-detail";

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
          className="gap-0.5 px-4 pb-2.5 pt-1"
        >
          <ContextBarDetails usage={usage} used={gauge?.used ?? null} />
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
        <View className="h-0.5 overflow-hidden rounded-full bg-border">
          <View
            className={`h-full rounded-full ${FILL_TONE_CLASS[gauge?.tone ?? "normal"]}`}
            style={{ width: `${gauge?.used ?? 0}%` }}
          />
        </View>
      </Pressable>
    </>
  );
}

function ContextBarDetails(props: {
  readonly usage: ContextWindowSnapshot | null;
  readonly used: number | null;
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
  return (
    <>
      <Text className="text-xs font-medium text-foreground">
        {props.used !== null
          ? gt`Context: ${{ used: props.used }}% used · ${{ usedTokens }} of ${{ max: formatContextWindowTokens(maxTokens) }} tokens`
          : gt`Context: ${{ usedTokens }} tokens used`}
      </Text>
      <Text className="text-xs text-foreground-muted">
        {threshold != null && threshold > 0
          ? gt`Compacts automatically at about ${{ tokens: formatContextWindowTokens(threshold) }} tokens.`
          : gt`Context compacts automatically when needed.`}
      </Text>
    </>
  );
}
