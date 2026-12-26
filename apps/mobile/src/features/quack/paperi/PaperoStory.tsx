import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { Papero } from "@t3tools/contracts/quack/paperi";
import { useGT } from "gt-react-native";
import { Pressable, View } from "react-native";

import { AppText as Text } from "../../../components/ui/AppText";
import * as Dialog from "../../../components/ui/Dialog";
import { Menu } from "../../../components/ui/Menu";
import { cn } from "../../../lib/cn";
import { useThreadShell } from "../../../state/entities";
import { quackEnvironment } from "../../../state/quack";
import { useAtomCommand } from "../../../state/use-atom-command";
import { threadHasUnseenCompletion } from "@t3tools/client-runtime/state/thread-list";
import { DuckImage, paperoDuckId } from "./PaperoDuck";

type StoryAction = "settings" | "rename" | "left" | "right";

export const PAPERO_STORY_SIZE = 56;

/** Whether the Papero's chat finished a reply the person has not opened yet. */
function usePaperoUnread(environmentId: EnvironmentId, papero: Papero) {
  const thread = useThreadShell(scopeThreadRef(environmentId, papero.threadId));
  return thread !== null && threadHasUnseenCompletion(thread);
}

/** Rename through the system prompt: the phone has no room for an inline field. */
function useRenamePapero(environmentId: EnvironmentId, papero: Papero) {
  const gt = useGT();
  const update = useAtomCommand(quackEnvironment.updatePapero);
  const commit = (name: string) => {
    const trimmed = name.trim();
    if (trimmed.length === 0) {
      Dialog.alert(gt`Duck name cannot be empty`);
      return;
    }
    if (trimmed !== papero.name)
      void update({ environmentId, input: { id: papero.id, name: trimmed } });
  };
  return () =>
    Dialog.prompt({
      title: gt`Rename duck`,
      initialValue: papero.name,
      confirmText: gt`Rename`,
      onConfirm: commit,
    });
}

/**
 * A Papero as a story bubble: duck face in a ring and its name below. The ring lights up while
 * its chat holds an unread reply, like an unseen story. Tap opens the chat, long press the rest.
 */
export function PaperoStory(props: {
  readonly environmentId: EnvironmentId;
  readonly papero: Papero;
  readonly canMoveLeft: boolean;
  readonly canMoveRight: boolean;
  readonly onOpen: () => void;
  readonly onSettings: () => void;
  readonly onMove: (direction: "left" | "right") => void;
}) {
  const gt = useGT();
  const { papero } = props;
  const unread = usePaperoUnread(props.environmentId, papero);
  const rename = useRenamePapero(props.environmentId, papero);
  const handlers: Record<StoryAction, () => void> = {
    settings: props.onSettings,
    rename,
    left: () => props.onMove("left"),
    right: () => props.onMove("right"),
  };
  return (
    <Menu
      shouldOpenOnLongPress
      title={papero.name}
      actions={[
        { id: "settings", title: gt`Settings`, image: "gearshape" },
        { id: "rename", title: gt`Rename`, image: "pencil" },
        {
          id: "left",
          title: gt`Move left`,
          image: "arrow.left",
          attributes: { disabled: !props.canMoveLeft },
        },
        {
          id: "right",
          title: gt`Move right`,
          image: "arrow.right",
          attributes: { disabled: !props.canMoveRight },
        },
      ]}
      onPressAction={({ nativeEvent }) => {
        if (Object.hasOwn(handlers, nativeEvent.event))
          handlers[nativeEvent.event as StoryAction]();
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          unread
            ? gt`Open the chat with ${{ name: papero.name }}, unread reply`
            : gt`Open the chat with ${{ name: papero.name }}`
        }
        className="w-[72px] items-center gap-1 active:opacity-60"
        onPress={props.onOpen}
      >
        <View
          className={cn(
            "rounded-full border-2 p-0.5",
            unread ? "border-primary" : "border-border-subtle",
          )}
        >
          <DuckImage duck={paperoDuckId(papero)} size={PAPERO_STORY_SIZE} circle />
        </View>
        <Text
          className={cn(
            "max-w-full text-xs",
            unread ? "font-t3-medium text-foreground" : "text-foreground-muted",
          )}
          numberOfLines={1}
        >
          {papero.name}
        </Text>
      </Pressable>
    </Menu>
  );
}
