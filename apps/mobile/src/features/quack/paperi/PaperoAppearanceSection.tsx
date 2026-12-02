import { useGT } from "gt-react-native";
import { Pressable, ScrollView, View } from "react-native";

import { AppTextInput } from "../../../components/ui/AppText";
import { ControlPill } from "../../../components/ui/ControlPill";
import { ListSection } from "../../../components/ui/ListSection";
import { cn } from "../../../lib/cn";
import { DUCK_IDS, DuckImage, randomDuck } from "./PaperoDuck";

/** The duck, a random pick, the name, and a strip of every duck to choose from. */
export function PaperoAppearanceSection(props: {
  readonly name: string;
  readonly onNameChange: (name: string) => void;
  readonly onNameBlur: () => void;
  readonly duck: string;
  readonly onDuckChange: (duck: string) => void;
}) {
  const gt = useGT();
  return (
    <ListSection title={gt("Appearance")}>
      <View className="items-center gap-3 px-4 pb-3 pt-5">
        <View className="absolute right-3 top-3">
          <ControlPill
            icon="dice"
            accessibilityLabel={gt("Randomize duck")}
            onPress={() => props.onDuckChange(randomDuck())}
          />
        </View>
        <DuckImage duck={props.duck} size={112} />
        <AppTextInput
          className="w-full text-center font-t3-bold text-lg"
          accessibilityLabel={gt("Name")}
          placeholder={gt("Name")}
          value={props.name}
          maxLength={80}
          onChangeText={props.onNameChange}
          onBlur={props.onNameBlur}
        />
      </View>
      <DuckStrip selected={props.duck} onSelect={props.onDuckChange} />
    </ListSection>
  );
}

function DuckStrip(props: {
  readonly selected: string;
  readonly onSelect: (duck: string) => void;
}) {
  const gt = useGT();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityLabel={gt("Duck")}
      contentContainerClassName="gap-1 px-3 pb-3"
    >
      {DUCK_IDS.map((id) => (
        <Pressable
          key={id}
          accessibilityRole="button"
          accessibilityLabel={id}
          accessibilityState={{ selected: props.selected === id }}
          className={cn(
            "size-12 items-center justify-center rounded-lg border border-transparent",
            props.selected === id && "border-border bg-subtle-strong",
          )}
          onPress={() => props.onSelect(id)}
        >
          <DuckImage duck={id} size={40} />
        </Pressable>
      ))}
    </ScrollView>
  );
}

export function PaperoInstructionsSection(props: {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly onBlur: () => void;
}) {
  const gt = useGT();
  return (
    <ListSection title={gt("Instructions")}>
      <View className="p-3">
        <AppTextInput
          multiline
          className="min-h-28"
          textAlignVertical="top"
          accessibilityLabel={gt("Instructions")}
          placeholder={gt(
            "What the Papero does and how. For example: you help me answer emails, short and friendly.",
          )}
          value={props.value}
          maxLength={20_000}
          onChangeText={props.onChange}
          onBlur={props.onBlur}
        />
      </View>
    </ListSection>
  );
}
