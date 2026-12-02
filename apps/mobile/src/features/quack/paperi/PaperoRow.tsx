import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId, Papero } from "@t3tools/contracts";
import { useGT } from "gt-react-native";
import { Pressable, View } from "react-native";

import { AppText as Text } from "../../../components/ui/AppText";
import { ControlPill } from "../../../components/ui/ControlPill";
import * as Dialog from "../../../components/ui/Dialog";
import { Menu } from "../../../components/ui/Menu";
import { useThreadShell } from "../../../state/entities";
import { quackEnvironment } from "../../../state/quack";
import { useAtomCommand } from "../../../state/use-atom-command";
import { ThreadRowStatus, threadRowStatusLabel } from "../../threads/thread-list-v2-items";
import {
  resolveThreadListV2RowStatus,
  threadHasUnseenCompletion,
} from "../../threads/threadListV2";
import { DuckImage, paperoDuckId } from "./PaperoDuck";

type RowAction = "settings" | "rename" | "up" | "down";

/** The status of the Papero's chat as its thread row would show it, or undefined while idle. */
function usePaperoChatStatus(environmentId: EnvironmentId, papero: Papero) {
  const thread = useThreadShell(scopeThreadRef(environmentId, papero.threadId));
  if (thread === null) return undefined;
  return threadRowStatusLabel(resolveThreadListV2RowStatus(thread), {
    goalActive: thread.goal?.status === "active",
    unread: threadHasUnseenCompletion(thread),
  });
}

/** Rename through the system prompt: the phone has no room for an inline field in the row. */
function useRenamePapero(environmentId: EnvironmentId, papero: Papero) {
  const gt = useGT();
  const update = useAtomCommand(quackEnvironment.updatePapero);
  const commit = (name: string) => {
    const trimmed = name.trim();
    if (trimmed.length === 0) {
      Dialog.alert(gt("Papero name cannot be empty"));
      return;
    }
    if (trimmed !== papero.name)
      void update({ environmentId, input: { id: papero.id, name: trimmed } });
  };
  return () =>
    Dialog.prompt({
      title: gt("Rename Papero"),
      initialValue: papero.name,
      confirmText: gt("Rename"),
      onConfirm: commit,
    });
}

/** A Papero's row: duck face, name and its chat's status. Tap opens the chat; "…" the rest. */
export function PaperoRow(props: {
  readonly environmentId: EnvironmentId;
  readonly papero: Papero;
  readonly canMoveUp: boolean;
  readonly canMoveDown: boolean;
  readonly onOpen: () => void;
  readonly onSettings: () => void;
  readonly onMove: (direction: "up" | "down") => void;
}) {
  const gt = useGT();
  const { papero } = props;
  const status = usePaperoChatStatus(props.environmentId, papero);
  const rename = useRenamePapero(props.environmentId, papero);
  const handlers: Record<RowAction, () => void> = {
    settings: props.onSettings,
    rename,
    up: () => props.onMove("up"),
    down: () => props.onMove("down"),
  };
  return (
    <View className="flex-row items-center gap-3 border-b border-border-subtle px-4 py-2.5">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={gt("Open the chat with {name}", { name: papero.name })}
        className="min-w-0 flex-1 flex-row items-center gap-3 active:opacity-60"
        onPress={props.onOpen}
      >
        <DuckImage duck={paperoDuckId(papero)} size={36} />
        <View className="min-w-0 flex-1 gap-0.5">
          <Text className="font-t3-medium text-base text-foreground" numberOfLines={1}>
            {papero.name}
          </Text>
          {status === undefined ? null : (
            <ThreadRowStatus
              environmentId={props.environmentId}
              selected={false}
              value={{ kind: "run", label: status, timerStartedAt: null }}
            />
          )}
        </View>
      </Pressable>
      <PaperoRowMenu
        name={papero.name}
        canMoveUp={props.canMoveUp}
        canMoveDown={props.canMoveDown}
        handlers={handlers}
      />
    </View>
  );
}

function PaperoRowMenu(props: {
  readonly name: string;
  readonly canMoveUp: boolean;
  readonly canMoveDown: boolean;
  readonly handlers: Readonly<Record<RowAction, () => void>>;
}) {
  const gt = useGT();
  const label = gt("Options for {name}", { name: props.name });
  return (
    <Menu
      accessible
      accessibilityRole="button"
      accessibilityLabel={label}
      title={props.name}
      actions={[
        { id: "settings", title: gt("Settings"), image: "gearshape" },
        { id: "rename", title: gt("Rename"), image: "pencil" },
        {
          id: "up",
          title: gt("Move up"),
          image: "arrow.up",
          attributes: { disabled: !props.canMoveUp },
        },
        {
          id: "down",
          title: gt("Move down"),
          image: "arrow.down",
          attributes: { disabled: !props.canMoveDown },
        },
      ]}
      onPressAction={({ nativeEvent }) => {
        if (Object.hasOwn(props.handlers, nativeEvent.event))
          props.handlers[nativeEvent.event as RowAction]();
      }}
    >
      <ControlPill icon="ellipsis" accessibilityLabel={label} />
    </Menu>
  );
}
