import type { NoteBlock } from "@t3tools/shared/quackNotes";
import { Pressable, View } from "react-native";

import { AppText as Text } from "../../components/ui/AppText";
import { NoteInlineText } from "./NoteInlineText";

const INDENT = 18;

/** One outline block, Logseq-style: a bullet, its depth, its text; raw markdown has no bullet. */
export function NoteBlockRow(props: {
  readonly block: NoteBlock;
  readonly onOpenTitle: (title: string) => void;
  /** Tapping the row (outside a link) edits it. */
  readonly onPress?: () => void;
  /** "Saved by <Papero>", for a journal line an agent added. */
  readonly badge?: string | null;
}) {
  const { block } = props;
  return (
    <Pressable
      disabled={props.onPress === undefined}
      onPress={props.onPress}
      className="flex-row items-start gap-2.5 rounded-lg py-1 active:bg-subtle"
      style={{ paddingLeft: block.depth * INDENT }}
    >
      {block.kind === "item" ? (
        <View className="h-6 w-2 items-center justify-center">
          <View className="size-1.5 rounded-full bg-foreground-muted" />
        </View>
      ) : null}
      <View className="min-w-0 flex-1 gap-1">
        <NoteInlineText text={block.text} onOpenTitle={props.onOpenTitle} />
        {props.badge ? (
          <View className="self-start rounded-md bg-primary/12 px-1.5 py-0.5">
            <Text className="text-3xs font-t3-medium text-primary">{props.badge}</Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}
