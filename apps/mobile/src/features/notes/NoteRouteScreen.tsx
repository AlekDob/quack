// Quack: one note of the vault, pushed from the Notes tab or a [[link]].
import { useNavigation, type StaticScreenProps } from "@react-navigation/native";
import { EnvironmentId, type QuackNoteMeta } from "@t3tools/contracts";
import {
  joinFrontmatter,
  notePaperoName,
  noteTitleFromPath,
  readNoteReaders,
  splitFrontmatter,
  writeNoteReaders,
} from "@t3tools/shared/quackNotes";
import { useGT } from "gt-react-native";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppBar } from "../../components/ui/AppBar";
import { AppText as Text } from "../../components/ui/AppText";
import { ScreenScrollView } from "../../components/ui/ScreenScrollView";
import { NoteBlocksEditor } from "./NoteBlocksEditor";
import { NoteReadersControl } from "./NoteReadersControl";
import { NoteBlocksSkeleton } from "./NotesSkeleton";
import {
  resolveNoteTitle,
  useNoteBody,
  useNotesIndex,
  useOpenNote,
  usePaperoNames,
} from "./notesState";

export type NoteParams = {
  readonly environmentId: string;
  readonly path: string;
};

/** "Collegata da": notes whose [[links]] name this one, newest first, from the index. */
function Backlinks(props: {
  readonly environmentId: EnvironmentId;
  readonly path: string;
  readonly index: ReadonlyMap<string, QuackNoteMeta>;
}) {
  const gt = useGT();
  const openNote = useOpenNote(props.environmentId);
  const title = noteTitleFromPath(props.path).toLowerCase();
  const backlinks = [...props.index.values()]
    .filter(
      (note) =>
        note.path !== props.path &&
        (note.links ?? []).some((link) => link.trim().toLowerCase() === title),
    )
    .sort((a, b) => b.updatedAt - a.updatedAt);
  if (backlinks.length === 0) return null;
  return (
    <View className="gap-1 border-t border-border-subtle pt-4">
      <Text className="font-t3-medium text-xs uppercase text-foreground-muted">
        {gt("Linked from", { $context: "heading, notes that link to this note" })}
      </Text>
      {backlinks.map((note) => (
        <Pressable
          key={note.path}
          accessibilityRole="link"
          onPress={() => openNote(note.path)}
          className="py-2 active:opacity-60"
        >
          <Text className="text-base text-md-link">{noteTitleFromPath(note.path)}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function MetaChips(props: { readonly labels: ReadonlyArray<string> }) {
  if (props.labels.length === 0) return null;
  return (
    <View className="flex-row flex-wrap gap-1.5">
      {props.labels.map((label) => (
        <View key={label} className="rounded-md bg-subtle-strong px-2 py-0.5">
          <Text className="text-xs text-foreground-secondary">{label}</Text>
        </View>
      ))}
    </View>
  );
}

function NoteBody(props: { readonly environmentId: EnvironmentId; readonly path: string }) {
  const gt = useGT();
  const { body, ready, save } = useNoteBody(props.environmentId, props.path);
  const { index } = useNotesIndex(props.environmentId);
  const paperi = usePaperoNames(props.environmentId);
  const openNote = useOpenNote(props.environmentId);
  const meta = index.get(props.path);
  const papero = notePaperoName(props.path);
  const frontmatter = splitFrontmatter(body);
  return (
    <View className="gap-4 px-5 pt-3">
      <View className="gap-1.5">
        <Text className="text-xs text-foreground-muted">
          {papero === null ? gt("Written by you") : gt("Memory of {name}", { name: papero })}
        </Text>
        <Text className="font-t3-bold text-2xl text-foreground">
          {noteTitleFromPath(props.path)}
        </Text>
        <MetaChips
          labels={[
            ...(meta?.type ? [meta.type] : []),
            ...(meta?.topics ?? []).map((topic) => `#${topic}`),
          ]}
        />
      </View>
      {/* Nothing writes before the body is here: a save would replace the note with an empty one. */}
      {ready ? (
        <NoteReadersControl
          readers={readNoteReaders(body)}
          paperi={paperi}
          onChange={(readers) => void save(writeNoteReaders(body, readers))}
        />
      ) : null}
      {ready ? (
        <NoteBlocksEditor
          content={frontmatter.content}
          onChange={(content) => void save(joinFrontmatter(frontmatter.lines, content))}
          onOpenTitle={(title) => openNote(resolveNoteTitle(index, title))}
        />
      ) : (
        <NoteBlocksSkeleton rows={5} label={gt("Loading the note")} />
      )}
      <Backlinks environmentId={props.environmentId} path={props.path} index={index} />
    </View>
  );
}

export function NoteRouteScreen({ route }: StaticScreenProps<NoteParams>) {
  const environmentId = EnvironmentId.make(route.params.environmentId);
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  return (
    <View className="flex-1 bg-screen">
      <AppBar
        title={noteTitleFromPath(route.params.path)}
        onBack={() => {
          if (navigation.canGoBack()) navigation.goBack();
        }}
      />
      <ScreenScrollView
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{ paddingBottom: insets.bottom + 48 }}
      >
        <NoteBody key={route.params.path} environmentId={environmentId} path={route.params.path} />
      </ScreenScrollView>
    </View>
  );
}
