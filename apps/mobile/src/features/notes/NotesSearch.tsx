import type { EnvironmentId, QuackNoteSearchResult } from "@t3tools/contracts";
import { noteTitleFromPath } from "@t3tools/shared/quackNotes";
import { useGT, useMessages } from "gt-react-native";
import { useRef, useState } from "react";
import { Pressable, View } from "react-native";

import { AppText as Text, AppTextInput as TextInput } from "../../components/ui/AppText";
import { useAtomCommand } from "../../state/use-atom-command";
import { readersLabel } from "./noteKinds";
import { NoteResultsSkeleton } from "./NotesSkeleton";
import { quackEnvironment, useOpenNote, usePaperoNames } from "./notesState";

type Found = QuackNoteSearchResult["notes"][number];
const SNIPPET = 160;

/** ~160 characters of the excerpt around the first word found, cut on spaces. */
function snippetAround(excerpt: string, words: ReadonlyArray<string>): string {
  const flat = excerpt.replace(/\s+/g, " ").trim();
  const lower = flat.toLowerCase();
  const at = Math.min(
    ...words.map((word) => lower.indexOf(word)).filter((index) => index >= 0),
    flat.length,
  );
  const start =
    at < SNIPPET / 2 || at === flat.length ? 0 : flat.lastIndexOf(" ", at - SNIPPET / 3) + 1;
  const piece = flat.slice(start, start + SNIPPET);
  return `${start > 0 ? "…" : ""}${piece}${start + SNIPPET < flat.length ? "…" : ""}`;
}

/** The snippet with every query word highlighted (case-insensitive). */
function Highlighted(props: { readonly text: string; readonly words: ReadonlyArray<string> }) {
  const escaped = props.words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const parts =
    escaped.length === 0
      ? [props.text]
      : props.text.split(new RegExp(`(${escaped.join("|")})`, "gi"));
  return (
    <Text className="text-sm leading-5 text-foreground-secondary" numberOfLines={3}>
      {parts.map((part, index) =>
        index % 2 === 1 ? (
          // oxlint-disable-next-line react/no-array-index-key -- parts are positional slices of one string
          <Text key={index} className="font-t3-medium rounded bg-warning/30 text-foreground">
            {part}
          </Text>
        ) : (
          part
        ),
      )}
    </Text>
  );
}

function ResultRow(props: {
  readonly note: Found;
  readonly words: ReadonlyArray<string>;
  readonly paperi: ReadonlyMap<string, string>;
  readonly onOpen: () => void;
}) {
  const m = useMessages();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={props.onOpen}
      className="gap-1 border-b border-border-subtle py-3 active:bg-subtle"
    >
      <View className="flex-row items-center gap-2">
        <Text className="min-w-0 flex-1 font-t3-medium text-base text-foreground" numberOfLines={1}>
          {noteTitleFromPath(props.note.path)}
        </Text>
        <View className="rounded-md bg-subtle-strong px-1.5 py-0.5">
          <Text className="text-3xs text-foreground-secondary" numberOfLines={1}>
            {readersLabel(props.note.agents, props.paperi, m)}
          </Text>
        </View>
      </View>
      <Highlighted text={snippetAround(props.note.excerpt, props.words)} words={props.words} />
    </Pressable>
  );
}

/** Cerca: the server's vault search, typed as you go. */
export function NotesSearch(props: { readonly environmentId: EnvironmentId }) {
  const gt = useGT();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<{
    readonly query: string;
    readonly notes: ReadonlyArray<Found>;
  } | null>(null);
  const latest = useRef(0);
  const search = useAtomCommand(quackEnvironment.searchNotes, {
    label: "notes search",
    reportFailure: false,
  });
  const paperi = usePaperoNames(props.environmentId);
  const openNote = useOpenNote(props.environmentId);
  const run = async (text: string) => {
    setQuery(text);
    const asked = ++latest.current;
    if (text.trim() === "") return setResults(null);
    const result = await search({
      environmentId: props.environmentId,
      input: { query: text, limit: 50 },
    });
    // A slower answer to an older query must not replace the newer one.
    if (asked === latest.current)
      setResults({ query: text, notes: result._tag === "Success" ? result.value.notes : [] });
  };
  const words = (results?.query ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  return (
    <View className="gap-2 px-5">
      <TextInput
        value={query}
        onChangeText={(text) => void run(text)}
        placeholder={gt("Search notes")}
        accessibilityLabel={gt("Search notes")}
        autoCorrect={false}
        returnKeyType="search"
        clearButtonMode="while-editing"
        className="min-h-11 rounded-xl bg-subtle px-3.5 py-2.5 text-base text-foreground"
      />
      {query.trim() === "" ? null : results?.query !== query ? (
        <NoteResultsSkeleton label={gt("Searching notes")} />
      ) : results.notes.length === 0 ? (
        <Text className="py-6 text-center text-sm text-foreground-muted">
          {gt("No note matches.")}
        </Text>
      ) : (
        results.notes.map((note) => (
          <ResultRow
            key={note.path}
            note={note}
            words={words}
            paperi={paperi}
            onOpen={() => openNote(note.path)}
          />
        ))
      )}
    </View>
  );
}
