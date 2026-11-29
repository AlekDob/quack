import { Image } from "expo-image";

import { useAppearancePreferences } from "../features/settings/appearance/AppearancePreferencesProvider";

// Quack: the duck mark, dark strokes on light themes and light strokes on dark ones.
const QUACK_MARK_SOURCES = {
  light: require("../../assets/quack-mark-light.png"),
  dark: require("../../assets/quack-mark-dark.png"),
} as const;
const QUACK_MARK_ASPECT_RATIO = 227 / 192;

export function QuackMark(props: { readonly height: number }) {
  const { themeAppearance } = useAppearancePreferences();
  return (
    <Image
      source={QUACK_MARK_SOURCES[themeAppearance]}
      accessibilityIgnoresInvertColors
      contentFit="contain"
      style={{ height: props.height, width: props.height * QUACK_MARK_ASPECT_RATIO }}
    />
  );
}
