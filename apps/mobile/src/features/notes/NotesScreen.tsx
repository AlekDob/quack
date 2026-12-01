// Quack: the Notes tab, the mobile Alek Notes: today's journal, search and the graph.
import type { EnvironmentId } from "@t3tools/contracts";
import { msg, useGT, useMessages } from "gt-react-native";
import { useState } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { EmptyState } from "../../components/ui/EmptyState";
import { ScreenScrollView } from "../../components/ui/ScreenScrollView";
import { SegmentedControl } from "../../components/ui/SegmentedControl";
import { NotesGraph } from "./NotesGraph";
import { NotesSearch } from "./NotesSearch";
import { NoteBlocksSkeleton } from "./NotesSkeleton";
import { NotesToday } from "./NotesToday";
import { useNotesIndex, useQuackEnvironmentId } from "./notesState";

type NotesView = "today" | "search" | "graph";

const VIEWS = [
  { value: "today", label: msg("Today", { $context: "tab, today's journal in Notes" }) },
  { value: "search", label: msg("Search", { $context: "tab, search the notes" }) },
  { value: "graph", label: msg("Graph", { $context: "tab, graph of the notes" }) },
] as const satisfies ReadonlyArray<{ readonly value: NotesView; readonly label: string }>;

function NotesBody(props: { readonly environmentId: EnvironmentId; readonly view: NotesView }) {
  const gt = useGT();
  const { index, ready, error } = useNotesIndex(props.environmentId);
  if (props.view === "search") return <NotesSearch environmentId={props.environmentId} />;
  if (!ready)
    return error === null ? (
      <View className="px-5">
        <NoteBlocksSkeleton rows={6} label={gt("Loading notes")} />
      </View>
    ) : (
      <EmptyState variant="plain" title={gt("Could not load the notes")} detail={error} />
    );
  return props.view === "today" ? (
    <NotesToday environmentId={props.environmentId} index={index} />
  ) : (
    <NotesGraph environmentId={props.environmentId} index={index} />
  );
}

export function NotesScreen() {
  const gt = useGT();
  const m = useMessages();
  const insets = useSafeAreaInsets();
  const environmentId = useQuackEnvironmentId();
  const [view, setView] = useState<NotesView>("today");
  if (environmentId === null)
    return (
      <EmptyState
        variant="plain"
        title={gt("Notes need a Quack server")}
        detail={gt(
          "Connect a Quack server, on your computer or a VPS, to read and write your notes here.",
        )}
      />
    );
  return (
    <ScreenScrollView
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={{ paddingBottom: insets.bottom + 96 }}
    >
      <View className="px-5 pb-2 pt-3">
        <SegmentedControl
          options={VIEWS.map((option) => ({ ...option, label: m(option.label) }))}
          selected={view}
          onSelect={setView}
          role="tab"
        />
      </View>
      <NotesBody environmentId={environmentId} view={view} />
    </ScreenScrollView>
  );
}
