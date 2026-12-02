import type { MenuAction } from "@react-native-menu/menu";
import { useGT } from "gt-react-native";
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";

import { AppText as Text } from "../../../components/ui/AppText";
import { ControlPill } from "../../../components/ui/ControlPill";
import { Menu } from "../../../components/ui/Menu";
import { cn } from "../../../lib/cn";

/** One line of the queue or of a day: a state button, the title, an optional detail and a menu. */
export function PlannerRow(props: {
  readonly title: string;
  readonly detail?: string;
  readonly struck?: boolean;
  readonly leading: ReactNode;
  readonly trailing?: ReactNode;
  readonly onPress?: () => void;
}) {
  return (
    <View className="flex-row items-center gap-3 border-b border-border-subtle px-4 py-1.5">
      {props.leading}
      <Pressable
        accessibilityRole={props.onPress ? "button" : undefined}
        disabled={!props.onPress}
        onPress={props.onPress}
        className="min-w-0 flex-1 gap-0.5 py-1 active:opacity-60"
      >
        <Text
          className={cn(
            "text-base text-foreground",
            props.struck && "text-foreground-muted line-through",
          )}
          numberOfLines={2}
        >
          {props.title}
        </Text>
        {props.detail ? (
          <Text className="text-sm text-foreground-muted" numberOfLines={1}>
            {props.detail}
          </Text>
        ) : null}
      </Pressable>
      {props.trailing}
    </View>
  );
}

/** The "…" menu of a row; `onAction` gets the picked action's id, a day action's too. */
export function PlannerRowMenu(props: {
  readonly title: string;
  readonly actions: MenuAction[];
  readonly onAction: (id: string) => void;
}) {
  const gt = useGT();
  const label = gt("Options for {name}", { name: props.title });
  return (
    <Menu
      accessible
      accessibilityRole="button"
      accessibilityLabel={label}
      title={props.title}
      actions={props.actions}
      onPressAction={({ nativeEvent }) => props.onAction(nativeEvent.event)}
    >
      <ControlPill icon="ellipsis" accessibilityLabel={label} />
    </Menu>
  );
}
