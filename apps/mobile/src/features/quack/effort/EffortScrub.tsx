import type { ProviderOptionSelection } from "@t3tools/contracts/model";
import * as Haptics from "expo-haptics";
import { type ReactNode, useEffectEvent, useRef, useState } from "react";
import { View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";

import { ComposerSurface } from "../../../components/ComposerSurface";
import { AppText as Text } from "../../../components/ui/AppText";
import { ComposerPopoverAnchor } from "../../threads/ComposerPopoverAnchor";
import { effortIndexAt, type EffortLevels } from "./effortLevels";

const HOLD_MS = 250;

type ActiveScrub = Pick<EffortLevels, "label" | "choices"> & {
  readonly start: number;
  readonly index: number;
};

/**
 * Tieni premuto il pulsante del modello e scorri per cambiare effort; il tocco breve apre le
 * impostazioni come prima. Saves once on release: every save is a server command.
 */
export function useEffortScrub(
  levels: EffortLevels | null,
  onSelect: (options: ReadonlyArray<ProviderOptionSelection>) => void,
) {
  const [active, setActive] = useState<ActiveScrub | null>(null);
  // Gesture events can outrun the render that shows them.
  const activeRef = useRef<ActiveScrub | null>(null);
  const show = (next: ActiveScrub | null) => {
    activeRef.current = next;
    setActive(next);
  };
  const tick = () => void Haptics.selectionAsync().catch(() => undefined);

  const onStart = useEffectEvent(() => {
    if (!levels) return;
    tick();
    show({
      label: levels.label,
      choices: levels.choices,
      start: levels.index,
      index: levels.index,
    });
  });
  const onMove = useEffectEvent((translationX: number) => {
    const current = activeRef.current;
    if (!current) return;
    const index = effortIndexAt(current.start, translationX, current.choices.length);
    if (index === current.index) return;
    tick();
    show({ ...current, index });
  });
  const onEnd = useEffectEvent((finished: boolean) => {
    const current = activeRef.current;
    if (!current) return;
    show(null);
    const picked = current.choices[current.index];
    if (!finished || current.index === current.start || !picked) return;
    const options = levels?.optionsFor(picked.id);
    if (options) onSelect(options);
  });
  // Built once, as a gesture replaced in the middle of a drag could lose it.
  const [gestures] = useState(() => {
    const pan = () =>
      Gesture.Pan()
        .activateAfterLongPress(HOLD_MS)
        .shouldCancelWhenOutside(false)
        .runOnJS(true)
        .onStart(() => onStart())
        .onUpdate((event) => onMove(event.translationX))
        .onFinalize((_event, success) => onEnd(success));
    return { on: pan(), off: pan().enabled(false) };
  });
  return { active, gesture: levels ? gestures.on : gestures.off };
}

type EffortScrub = ReturnType<typeof useEffortScrub>;

export function EffortScrubArea(props: {
  readonly scrub: EffortScrub;
  readonly children: ReactNode;
}) {
  return (
    <GestureDetector gesture={props.scrub.gesture}>
      <View collapsable={false}>{props.children}</View>
    </GestureDetector>
  );
}

/** Above the composer, because the finger covers the pill and the composer clips its children. */
export function EffortScrubBubble(props: { readonly scrub: EffortScrub }) {
  const { active } = props.scrub;
  if (!active) return null;
  return (
    <ComposerPopoverAnchor passthrough>
      <View className="items-end">
        <ComposerSurface
          animateLayout={false}
          style={{ borderRadius: 18, borderCurve: "circular", padding: 12 }}
        >
          <View className="min-w-[168px] gap-2.5">
            <View className="flex-row items-baseline justify-between gap-4">
              <Text className="text-sm text-foreground-muted">{active.label}</Text>
              <Text accessibilityLiveRegion="polite" className="text-base font-t3-bold">
                {active.choices[active.index]?.label}
              </Text>
            </View>
            <View className="flex-row gap-1">
              {active.choices.map((choice, index) => (
                <View
                  key={choice.id}
                  className={`h-1.5 flex-1 rounded-full ${
                    index <= active.index ? "bg-primary" : "bg-subtle-strong"
                  }`}
                />
              ))}
            </View>
          </View>
        </ComposerSurface>
      </View>
    </ComposerPopoverAnchor>
  );
}
