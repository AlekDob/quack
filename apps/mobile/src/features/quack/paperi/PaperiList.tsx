import { useAtomValue } from "@effect/atom-react";
import { StackActions, useNavigation } from "@react-navigation/native";
import type { EnvironmentId, Papero } from "@t3tools/contracts";
import { movePaperoInOrder, orderPaperi } from "@t3tools/shared/paperoOrder";
import { AsyncResult } from "effect/reactivity";
import { useGT } from "gt-react-native";
import { View } from "react-native";

import { AppText as Text } from "../../../components/ui/AppText";
import { EmptyState } from "../../../components/ui/EmptyState";
import { mobilePreferencesAtom, saveMobilePreferences } from "../../../state/preferences";
import { usePaperi, useQuackEnvironmentId, useUnreachableQuackServer } from "../../../state/quack";
import { useAtomCommand } from "../../../state/use-atom-command";
import { useOpenWorkspaceDetail } from "../../layout/useOpenWorkspaceDetail";
import { QuackSkeleton } from "../QuackSkeleton";
import { PaperoRow } from "./PaperoRow";
import type { PaperoRouteParams } from "./PaperoRouteScreen";

const NO_ORDER: ReadonlyArray<string> = [];

/** The order the person arranged, kept on this device like web keeps it in the browser. */
function usePaperiOrder() {
  const preferences = useAtomValue(mobilePreferencesAtom);
  const save = useAtomCommand(saveMobilePreferences);
  const order = AsyncResult.isSuccess(preferences)
    ? (preferences.value.paperiOrder ?? NO_ORDER)
    : NO_ORDER;
  return { order, saveOrder: (next: ReadonlyArray<string>) => void save({ paperiOrder: next }) };
}

/** Quack's Paperi: each row opens its permanent chat. */
export function PaperiList() {
  const gt = useGT();
  const environmentId = useQuackEnvironmentId();
  const unreachable = useUnreachableQuackServer(environmentId);
  const { paperi, error } = usePaperi(environmentId);
  const { order } = usePaperiOrder();
  if (error !== null && paperi === null) {
    return <Text className="px-5 py-3 text-sm text-danger-foreground">{error}</Text>;
  }
  if (unreachable && paperi === null) {
    return (
      <EmptyState
        variant="plain"
        title={gt`${{ server: unreachable.label }} is not reachable`}
        detail={unreachable.error ?? gt`Check it in Settings, or choose another Quack server.`}
      />
    );
  }
  if (environmentId === null || paperi === null) {
    // As many rows as the saved order names, so the list does not jump when it arrives.
    return <QuackSkeleton label={gt`Loading your agents`} rows={order.length || 3} />;
  }
  if (paperi.length === 0) {
    return (
      <EmptyState
        variant="plain"
        title={gt`No agents yet`}
        detail={gt`Create one in Quack on your computer, then talk to it from here.`}
      />
    );
  }
  return <PaperiRows environmentId={environmentId} paperi={paperi} />;
}

function PaperiRows(props: {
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
    <View>
      {shown.map((papero, index) => (
        <PaperoRow
          key={papero.id}
          environmentId={environmentId}
          papero={papero}
          canMoveUp={index > 0}
          canMoveDown={index < shown.length - 1}
          onMove={(direction) => move(index, direction === "up" ? -1 : 1)}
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
  );
}
