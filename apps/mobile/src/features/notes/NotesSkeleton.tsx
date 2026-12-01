import { View } from "react-native";

const WIDTHS = ["82%", "64%", "74%", "52%", "68%"] as const;

/** Bullet rows the height of real blocks, while a note or a list loads. */
export function NoteBlocksSkeleton(props: { readonly rows?: number; readonly label: string }) {
  return (
    <View role="status" accessibilityLabel={props.label} className="gap-3 py-2">
      {Array.from({ length: props.rows ?? 4 }, (_, index) => (
        <View key={index} className="h-6 flex-row items-center gap-3">
          <View className="size-1.5 rounded-full bg-subtle-strong" />
          <View
            className="h-3.5 rounded bg-subtle-strong"
            style={{ width: WIDTHS[index % WIDTHS.length] }}
          />
        </View>
      ))}
    </View>
  );
}

/** Search results while the server answers: a title, a badge and two snippet lines each. */
export function NoteResultsSkeleton(props: { readonly label: string }) {
  return (
    <View role="status" accessibilityLabel={props.label}>
      {WIDTHS.slice(0, 3).map((width, index) => (
        // oxlint-disable-next-line react/no-array-index-key -- placeholder rows have no identity
        <View key={index} className="gap-2 border-b border-border-subtle py-3">
          <View className="h-6 flex-row items-center gap-2">
            <View className="h-4 rounded bg-subtle-strong" style={{ width }} />
            <View className="ml-auto h-4 w-16 rounded-md bg-subtle-strong" />
          </View>
          <View className="h-3 w-full rounded bg-subtle-strong" />
          <View className="h-3 w-3/5 rounded bg-subtle-strong" />
        </View>
      ))}
    </View>
  );
}
