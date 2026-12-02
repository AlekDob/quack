import { useAtomValue } from "@effect/atom-react";
import { StackActions, useNavigation } from "@react-navigation/native";
import type { EnvironmentId, Papero } from "@t3tools/contracts";
import { movePaperoInOrder, orderPaperi } from "@t3tools/shared/paperoOrder";
import { AsyncResult } from "effect/reactivity";
import { useGT } from "gt-react-native";
import { ScrollView, View } from "react-native";

import { mobilePreferencesAtom, saveMobilePreferences } from "../../../state/preferences";
import { usePaperi, useQuackEnvironmentId } from "../../../state/quack";
import { useAtomCommand } from "../../../state/use-atom-command";
import { useOpenWorkspaceDetail } from "../../layout/useOpenWorkspaceDetail";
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
 * The person's agents in a strip at the top of the thread list, like stories. It stays out of
 * the way when there is nothing to show: no Quack server, no agents, or the server is down.
 */
export function PaperiStories() {
  const gt = useGT();
  const environmentId = useQuackEnvironmentId();
  const { paperi } = usePaperi(environmentId);
  const { order } = usePaperiOrder();
  if (environmentId === null) return null;
  if (paperi === null) {
    // Only while a saved order says agents are coming, so a phone without them never flashes.
    return order.length === 0 ? null : (
      <StoriesSkeleton label={gt`Loading your agents`} count={order.length} />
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
      <View className="flex-row gap-1 px-3 py-2">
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

/** Still bubbles, not pulsing: a repainting animation keeps the GPU busy while it waits. */
function StoriesSkeleton(props: { readonly label: string; readonly count: number }) {
  return (
    <View role="status" accessibilityLabel={props.label} className="flex-row gap-1 px-3 py-2">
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
