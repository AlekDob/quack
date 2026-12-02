import { View } from "react-native";

/**
 * Rows the shape of the list on its way. Still, not pulsing: a repainting animation would keep
 * the GPU busy for as long as the list waits.
 */
export function QuackSkeleton(props: { readonly label: string; readonly rows?: number }) {
  return (
    <View role="status" accessibilityLabel={props.label} className="gap-1 px-4 py-2">
      {Array.from({ length: Math.max(props.rows ?? 3, 1) }, (_, index) => (
        <View key={index} className="h-14 flex-row items-center gap-3 px-1">
          <View className="size-9 rounded-lg bg-subtle-strong" />
          <View className="h-3.5 w-36 rounded bg-subtle-strong" />
        </View>
      ))}
    </View>
  );
}
