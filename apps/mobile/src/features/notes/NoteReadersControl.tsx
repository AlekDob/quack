import type { NoteReaders } from "@t3tools/shared/quackNotes";
import { msg, useGT, useMessages } from "gt-react-native";
import { useState } from "react";
import { ScrollView, View } from "react-native";

import { AppText as Text } from "../../components/ui/AppText";
import { Chip } from "../../components/ui/Chip";
import { SegmentedControl } from "../../components/ui/SegmentedControl";

type Mode = "tutti" | "some" | "nessuno";

const MODES = [
  { value: "tutti", label: msg("All agents") },
  { value: "some", label: msg("Only some", { $context: "which agents read a note" }) },
  { value: "nessuno", label: msg("No agent") },
] as const satisfies ReadonlyArray<{ readonly value: Mode; readonly label: string }>;

/** "La leggono": which agents may read the note, written to its `agenti` frontmatter. */
export function NoteReadersControl(props: {
  readonly readers: NoteReaders;
  readonly paperi: ReadonlyMap<string, string>;
  readonly onChange: (readers: NoteReaders) => void;
}) {
  const gt = useGT();
  const m = useMessages();
  // "Only some" with nobody picked yet has nothing to write: it stays here until a chip is.
  const [picking, setPicking] = useState(false);
  const chosen = typeof props.readers === "string" ? [] : props.readers;
  const mode: Mode = typeof props.readers !== "string" || picking ? "some" : props.readers;
  const select = (next: Mode) => {
    setPicking(next === "some");
    if (next !== "some") props.onChange(next);
  };
  // Removing the last Papero leaves nobody reading the note.
  const toggle = (id: string) => {
    const next = chosen.includes(id) ? chosen.filter((each) => each !== id) : [...chosen, id];
    setPicking(next.length === 0 ? false : picking);
    props.onChange(next.length === 0 ? "nessuno" : next);
  };
  return (
    <View className="gap-2">
      <Text className="font-t3-medium text-xs uppercase text-foreground-muted">
        {gt("Read by", { $context: "heading, the agents that may read this note" })}
      </Text>
      <SegmentedControl
        size="compact"
        options={MODES.map((option) => ({ ...option, label: m(option.label) }))}
        selected={mode}
        onSelect={select}
      />
      {mode === "some" ? (
        props.paperi.size === 0 ? (
          <Text className="text-sm text-foreground-muted">{gt("No Papero yet.")}</Text>
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerClassName="gap-2"
          >
            {[...props.paperi].map(([id, name]) => (
              <Chip
                key={id}
                label={name}
                selected={chosen.includes(id)}
                onPress={() => toggle(id)}
              />
            ))}
          </ScrollView>
        )
      ) : null}
    </View>
  );
}
