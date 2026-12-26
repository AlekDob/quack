import { useNavigation, type StaticScreenProps } from "@react-navigation/native";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { Papero } from "@t3tools/contracts/quack/paperi";
import { useGT } from "gt-react-native";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppBar } from "../../../components/ui/AppBar";
import { AppText as Text } from "../../../components/ui/AppText";
import { ListRow } from "../../../components/ui/ListRow";
import { ListSection } from "../../../components/ui/ListSection";
import { ScreenScrollView } from "../../../components/ui/ScreenScrollView";
import { useThreadShell } from "../../../state/entities";
import { usePaperi } from "../../../state/quack";
import { useOpenWorkspaceDetail } from "../../layout/useOpenWorkspaceDetail";
import { QuackSkeleton } from "../QuackSkeleton";
import { PaperoAppearanceSection, PaperoInstructionsSection } from "./PaperoAppearanceSection";
import { PaperoMemorySection } from "./PaperoMemorySection";
import { PaperoRemoveSection } from "./PaperoRemoveSection";
import { usePaperoAutosaveForm } from "./usePaperoAutosaveForm";

export type PaperoRouteParams = {
  readonly environmentId: string;
  readonly paperoId: string;
};

/** One Papero's page: its face, name, instructions, model, memory and removal. */
export function PaperoRouteScreen({ route }: StaticScreenProps<PaperoRouteParams>) {
  const gt = useGT();
  const navigation = useNavigation();
  const environmentId = EnvironmentId.make(route.params.environmentId);
  const { paperi } = usePaperi(environmentId);
  const papero = paperi?.find((item) => item.id === route.params.paperoId);
  const back = () => {
    if (navigation.canGoBack()) navigation.goBack();
  };
  return (
    <View className="flex-1 bg-screen">
      <AppBar title={papero?.name ?? gt`Duck`} onBack={back} />
      {paperi === null ? (
        <QuackSkeleton label={gt`Loading the duck`} rows={4} />
      ) : papero === undefined ? (
        <Text className="px-5 py-6 text-sm text-foreground-muted">
          {gt`This duck no longer exists.`}
        </Text>
      ) : (
        <SavedPapero key={papero.id} environmentId={environmentId} papero={papero} onGone={back} />
      )}
    </View>
  );
}

function SavedPapero(props: {
  readonly environmentId: EnvironmentId;
  readonly papero: Papero;
  readonly onGone: () => void;
}) {
  const insets = useSafeAreaInsets();
  const form = usePaperoAutosaveForm(props.environmentId, props.papero);
  return (
    <ScreenScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerClassName="gap-6 px-4 pt-4"
      contentContainerStyle={{ paddingBottom: insets.bottom + 48 }}
    >
      <PaperoAppearanceSection
        name={form.name}
        onNameChange={form.setName}
        onNameBlur={form.saveNow}
        duck={form.duck}
        onDuckChange={form.setDuck}
      />
      <PaperoInstructionsSection
        value={form.instructions}
        onChange={form.setInstructions}
        onBlur={form.saveNow}
      />
      <PaperoModelSection environmentId={props.environmentId} papero={props.papero} />
      <PaperoMemorySection environmentId={props.environmentId} papero={props.papero} />
      <PaperoRemoveSection
        environmentId={props.environmentId}
        papero={props.papero}
        beforeRemove={form.stop}
        onRemoveFailed={form.resume}
        onRemoved={props.onGone}
      />
    </ScreenScrollView>
  );
}

/**
 * Model and permissions live on the Papero's chat, so they change from the chat's own settings;
 * this row shows the model and opens that chat.
 */
function PaperoModelSection(props: {
  readonly environmentId: EnvironmentId;
  readonly papero: Papero;
}) {
  const gt = useGT();
  const openDetail = useOpenWorkspaceDetail();
  const thread = useThreadShell(scopeThreadRef(props.environmentId, props.papero.threadId));
  return (
    <ListSection
      title={gt`Model`}
      footer={gt`Change the model and permissions from the chat's settings.`}
    >
      <ListRow
        icon="text.bubble"
        label={thread?.modelSelection.model ?? gt`Configure a provider first`}
        description={gt`Open the chat`}
        onPress={() =>
          openDetail({
            name: "Thread",
            params: { environmentId: props.environmentId, threadId: props.papero.threadId },
          })
        }
      />
    </ListSection>
  );
}
