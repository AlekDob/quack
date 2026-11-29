import { Platform, PlatformColor, View } from "react-native";

const DOT_SIZE = 8;
// Leading padding of the row content: px-5 on the iPhone list, 12 px in the sidebar and on Android.
const gutterWidth = (sidebarPane: boolean) => (sidebarPane || Platform.OS !== "ios" ? 12 : 20);
const UNREAD_BLUE = Platform.OS === "ios" ? PlatformColor("systemBlue") : "#007AFF";

/**
 * Quack: Mail-style unread dot. It sits in the row's leading padding, so read and unread rows keep
 * the same layout. `in: "content"` hangs it left of a view that starts at the content edge;
 * `in: "padded"` places it inside the padded row view. `centerY` is its center within
 * that view; omitted centers it vertically.
 */
export function ThreadUnreadDot(props: {
  readonly sidebarPane: boolean;
  readonly in: "content" | "padded";
  readonly centerY?: number;
}) {
  const inset = (gutterWidth(props.sidebarPane) - DOT_SIZE) / 2;
  return (
    <View
      pointerEvents="none"
      style={{
        backgroundColor: UNREAD_BLUE,
        borderRadius: DOT_SIZE / 2,
        height: DOT_SIZE,
        position: "absolute",
        ...(props.in === "content" ? { marginRight: inset, right: "100%" } : { left: inset }),
        marginTop: -DOT_SIZE / 2,
        top: props.centerY ?? "50%",
        width: DOT_SIZE,
      }}
    />
  );
}
