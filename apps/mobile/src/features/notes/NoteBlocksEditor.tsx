import {
  newNoteItem,
  parseNoteBlocks,
  serializeNoteBlocks,
  shiftNoteBlock,
  type NoteBlock,
} from "@t3tools/shared/quackNotes";
import { useGT } from "gt-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { AppText as Text, AppTextInput as TextInput } from "../../components/ui/AppText";
import { IconButton } from "../../components/ui/IconButton";
import { NoteBlockRow } from "./NoteBlockRow";

interface Editing {
  readonly index: number;
  readonly text: string;
}

const replaceAt = (blocks: ReadonlyArray<NoteBlock>, index: number, ...items: Array<NoteBlock>) => [
  ...blocks.slice(0, index),
  ...items,
  ...blocks.slice(index + 1),
];

function EditToolbar(props: {
  readonly onShift: (delta: 1 | -1) => void;
  readonly onRemove: () => void;
  readonly onDone: () => void;
}) {
  const gt = useGT();
  return (
    <View className="flex-row items-center gap-1 py-1">
      <IconButton
        icon="arrow.left"
        accessibilityLabel={gt("Outdent block")}
        onPress={() => props.onShift(-1)}
      />
      <IconButton
        icon="arrow.right"
        accessibilityLabel={gt("Indent block")}
        onPress={() => props.onShift(1)}
      />
      <IconButton
        icon={{ ios: "trash", android: "remove" }}
        variant="danger"
        accessibilityLabel={gt("Delete block")}
        onPress={props.onRemove}
      />
      <Pressable
        accessibilityRole="button"
        onPress={props.onDone}
        className="ml-auto px-3 py-2 active:opacity-60"
      >
        <Text className="font-t3-medium text-sm text-primary">
          {gt("Done", { $context: "button, stop editing a block" })}
        </Text>
      </Pressable>
    </View>
  );
}

/**
 * The note's outline: tap a block to edit it, Return starts the next block, the toolbar indents,
 * outdents or deletes. Every change saves the whole content through `onChange`.
 */
export function NoteBlocksEditor(props: {
  readonly content: string;
  readonly onChange: (content: string) => void;
  readonly onOpenTitle: (title: string) => void;
}) {
  const gt = useGT();
  const blocks = parseNoteBlocks(props.content);
  const [editing, setEditing] = useState<Editing | null>(null);
  const save = (next: ReadonlyArray<NoteBlock>) => props.onChange(serializeNoteBlocks(next));
  const withText = (): ReadonlyArray<NoteBlock> => {
    const block = editing === null ? undefined : blocks[editing.index];
    if (editing === null || block === undefined || block.text === editing.text) return blocks;
    return replaceAt(blocks, editing.index, { ...block, text: editing.text });
  };
  const commit = () => {
    const next = withText();
    if (next !== blocks) save(next);
    setEditing(null);
  };
  const splitAfter = () => {
    if (editing === null) return;
    const next = withText();
    const item = newNoteItem(next[editing.index]?.depth ?? 0);
    save(replaceAt(next, editing.index, next[editing.index]!, item));
    setEditing({ index: editing.index + 1, text: "" });
  };
  const shift = (delta: 1 | -1) => {
    if (editing === null) return;
    save(shiftNoteBlock(withText(), editing.index, delta));
  };
  const remove = () => {
    if (editing === null) return;
    save(replaceAt(blocks, editing.index));
    setEditing(null);
  };
  const append = () => {
    const next = [...withText(), newNoteItem()];
    save(next);
    setEditing({ index: next.length - 1, text: "" });
  };
  return (
    <View className="gap-0.5">
      {blocks.map((block, index) =>
        editing?.index === index ? (
          // oxlint-disable-next-line react/no-array-index-key -- a block is a line of the note; its position is its identity
          <View key={index} style={{ paddingLeft: block.depth * 18 }}>
            <TextInput
              autoFocus
              multiline={block.kind === "raw"}
              value={editing.text}
              onChangeText={(text) => setEditing({ index, text })}
              onSubmitEditing={block.kind === "item" ? splitAfter : undefined}
              submitBehavior={block.kind === "item" ? "submit" : undefined}
              onBlur={commit}
              accessibilityLabel={gt("Block text")}
              className="min-h-10 rounded-lg bg-subtle px-2.5 py-2 text-base text-foreground"
            />
            <EditToolbar onShift={shift} onRemove={remove} onDone={commit} />
          </View>
        ) : block.kind === "raw" && block.text.trim() === "" ? null : (
          <NoteBlockRow
            // oxlint-disable-next-line react/no-array-index-key -- a block is a line of the note; its position is its identity
            key={index}
            block={block}
            onOpenTitle={props.onOpenTitle}
            onPress={() => setEditing({ index, text: block.text })}
          />
        ),
      )}
      <Pressable
        accessibilityRole="button"
        onPress={append}
        className="self-start py-3 active:opacity-60"
      >
        <Text className="text-sm text-primary">{gt("Add a block")}</Text>
      </Pressable>
    </View>
  );
}
