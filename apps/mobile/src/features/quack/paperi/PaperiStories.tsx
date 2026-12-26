import { useAtomValue } from "@effect/atom-react";
import { StackActions, useNavigation } from "@react-navigation/native";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { Papero } from "@t3tools/contracts/quack/paperi";
import { movePaperoInOrder, orderPaperi } from "@t3tools/shared/paperoOrder";
import { AsyncResult } from "effect/reactivity";
import { useGT } from "gt-react-native";
import { Pressable, ScrollView, View } from "react-native";

import { AppText as Text } from "../../../components/ui/AppText";
import { SymbolView } from "../../../components/ui/AppSymbol";

import { mobilePreferencesAtom, saveMobilePreferences } from "../../../state/preferences";
import { usePaperi, useQuackEnvironmentId, useUnreachableQuackServer } from "../../../state/quack";
import { useAtomCommand } from "../../../state/use-atom-command";
import { useOpenWorkspaceDetail } from "../../layout/useOpenWorkspaceDetail";
import { openSettings } from "../../settings/settings-navigation";
import { PAPERO_STORY_SIZE, PaperoStory } from "./PaperoStory";
import type { PaperoRouteParams } from "./PaperoRouteScreen";

const NO_ORDER: ReadonlyArray<string> = [];
// Bubble plus its ring and padding, so the skeleton matches the real row.
const STORY_RING_SIZE = PAPERO_STORY_SIZE + 8;

/** The order the person arranged, kept on this device like web keeps it in the browser. */
function usePaperiOrder() {
  const preferences = useAtomValue(mobilePreferencesAtom);
  const save = useAtomCommand(saveMobilePreferences);
  const order = AsyncResult.isSuccess(preferences)
    ? (preferences.value.paperiOrder ?? NO_ORDER)
    : NO_ORDER;
  return { order, saveOrder: (next: ReadonlyArray<string>) => void save({ paperiOrder: next }) };
}

/**
 * The person's agents in a strip at the top of the thread list, like stories. With no agents it
 * stays out of the way; when the chosen server cannot list them it says so, because the default
 * server is just the first linked one and may not be a Quack server at all.
 */
export function PaperiStories() {
  const gt = useGT();
  const environmentId = useQuackEnvironmentId();
  const { paperi, error } = usePaperi(environmentId);
  const unreachable = useUnreachableQuackServer(environmentId);
  const { order } = usePaperiOrder();
  if (environmentId === null) return null;
  if (paperi === null && (error !== null || unreachable !== null)) return <ChooseQuackServerRow />;
  if (paperi === null) {
    // Only while a saved order says agents are coming, so a phone without them never flashes.
    return order.length === 0 ? null : (
      <StoriesSkeleton label={gt`Loading your ducks`} count={order.length} />
    );
  }
  if (paperi.length === 0) return null;
  return <PaperiStoriesRow environmentId={environmentId} paperi={paperi} />;
}

function PaperiStoriesRow(props: {
  readonly environmentId: EnvironmentId;
  readonly paperi: ReadonlyArray<Papero>;
}) {
  const { environmentId, paperi } = props;
  const navigation = useNavigation();
  const openDetail = useOpenWorkspaceDetail();
  const { order, saveOrder } = usePaperiOrder();
  const shown = orderPaperi(paperi, order);
  const move = (index: number, step: -1 | 1) => {
    const over = shown[index + step];
    const active = shown[index];
    if (!over || !active) return;
    saveOrder(movePaperoInOrder({ order, paperi, activeId: active.id, overId: over.id }));
  };
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <View className="flex-row gap-1 px-3 pb-5 pt-2">
        {shown.map((papero, index) => (
          <PaperoStory
            key={papero.id}
            environmentId={environmentId}
            papero={papero}
            canMoveLeft={index > 0}
            canMoveRight={index < shown.length - 1}
            onMove={(direction) => move(index, direction === "left" ? -1 : 1)}
            onOpen={() =>
              openDetail({ name: "Thread", params: { environmentId, threadId: papero.threadId } })
            }
            onSettings={() =>
              navigation.dispatch(
                StackActions.push("Papero", {
                  environmentId,
                  paperoId: papero.id,
                } satisfies PaperoRouteParams),
              )
            }
          />
        ))}
      </View>
    </ScrollView>
  );
}

/** Points to Settings > General > Quack server, where the person picks the server with agents. */
function ChooseQuackServerRow() {
  const gt = useGT();
  const navigation = useNavigation();
  return (
    <Pressable
      accessibilityRole="button"
      className="mx-4 my-2 flex-row items-center gap-2 rounded-xl bg-subtle px-3 py-2.5 active:opacity-60"
      onPress={() => openSettings(navigation, "SettingsProjectGrouping")}
    >
      <SymbolView name="person.2" size={14} tintColorClassName="accent-foreground-muted" />
      <Text className="flex-1 text-sm text-foreground-muted" numberOfLines={2}>
        {gt`Ducks are not available on this server. Choose your Quack server`}
      </Text>
      <SymbolView name="chevron.right" size={12} tintColorClassName="accent-foreground-muted" />
    </Pressable>
  );
}

/** Still bubbles, not pulsing: a repainting animation keeps the GPU busy while it waits. */
function StoriesSkeleton(props: { readonly label: string; readonly count: number }) {
  return (
    <View role="status" accessibilityLabel={props.label} className="flex-row gap-1 px-3 pb-5 pt-2">
      {Array.from({ length: props.count }, (_, index) => (
        <View key={index} className="w-[72px] items-center gap-1">
          <View
            className="rounded-full bg-subtle-strong"
            style={{ width: STORY_RING_SIZE, height: STORY_RING_SIZE }}
          />
          <View className="h-3 w-12 rounded bg-subtle-strong" />
        </View>
      ))}
    </View>
  );
}
