import { PlatformColor } from "react-native";

import { SymbolView } from "../../components/ui/AppSymbol";

const CHECKED_TINT = PlatformColor("systemBlue");
const UNCHECKED_TINT = PlatformColor("systemGray3");

/** Quack: the leading circle of a row in Mail-style Edit mode (iOS only). */
export function ThreadSelectionCircle(props: { readonly checked: boolean }) {
  return (
    <SymbolView
      name={props.checked ? "checkmark.circle.fill" : "circle"}
      size={22}
      tintColor={props.checked ? CHECKED_TINT : UNCHECKED_TINT}
      type="monochrome"
    />
  );
}
