import type { EnvironmentId, QuackNoteMeta } from "@t3tools/contracts";
import {
  appendDailyBlock,
  dailyNoteDay,
  dailyNotePath,
  notePaperoName,
  parseNoteBlocks,
  parseNoteInline,
  romeDayId,
  splitFrontmatter,
  type NoteBlock,
} from "@t3tools/shared/quackNotes";
import { useGT, useLocale } from "gt-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { AppText as Text, AppTextInput as TextInput } from "../../components/ui/AppText";
import { NoteBlockRow } from "./NoteBlockRow";
import { NoteBlocksSkeleton } from "./NotesSkeleton";
import { resolveNoteTitle, useNote, useNoteBody, useOpenNote } from "./notesState";

const PAGE = 7;

/** The journal's blocks, without the "# day" title the header already shows. */
function dailyBlocks(body: string, day: string): Array<NoteBlock> {
  return parseNoteBlocks(splitFrontmatter(body).content).filter(
    (block) =>
      block.kind === "item" || (block.text.trim() !== "" && block.text.trim() !== `# ${day}`),
  );
}

/** The Papero that saved the note a journal line links to, if any. */
function savedBy(block: NoteBlock, index: ReadonlyMap<string, QuackNoteMeta>): string | null {
  for (const part of parseNoteInline(block.text)) {
    if (part.kind !== "link") continue;
    const name = notePaperoName(resolveNoteTitle(index, part.title));
    if (name !== null) return name;
  }
  return null;
}

function DayHeading(props: {
  readonly day: string;
  readonly today: boolean;
  readonly onPress: () => void;
}) {
  const gt = useGT();
  const locale = useLocale();
  const date = new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date(`${props.day}T12:00:00`));
  return (
    <Pressable
      accessibilityRole="link"
      onPress={props.onPress}
      className="pb-1 pt-5 active:opacity-60"
    >
      <Text className="font-t3-bold text-xl text-foreground">
        {props.today ? gt("Today", { $context: "journal heading, today's date" }) : date}
      </Text>
      {props.today ? <Text className="text-xs text-foreground-muted">{date}</Text> : null}
    </Pressable>
  );
}

function DailyDay(props: {
  readonly environmentId: EnvironmentId;
  readonly day: string;
  readonly today: boolean;
  readonly index: ReadonlyMap<string, QuackNoteMeta>;
}) {
  const gt = useGT();
  const path = dailyNotePath(props.day);
  const { note, ready } = useNote(props.environmentId, path);
  const openNote = useOpenNote(props.environmentId);
  const openTitle = (title: string) => openNote(resolveNoteTitle(props.index, title));
  const blocks = note === null ? [] : dailyBlocks(note.body, props.day);
  return (
    <View>
      <DayHeading day={props.day} today={props.today} onPress={() => openNote(path)} />
      {!ready ? (
        <NoteBlocksSkeleton rows={3} label={gt("Loading this day")} />
      ) : blocks.length === 0 ? (
        <Text className="py-1 text-sm text-foreground-muted">{gt("Nothing written yet.")}</Text>
      ) : (
        blocks.map((block, at) => {
          const papero = savedBy(block, props.index);
          return (
            <NoteBlockRow
              // oxlint-disable-next-line react/no-array-index-key -- a block is a line of the note; its position is its identity
              key={at}
              block={block}
              onOpenTitle={openTitle}
              badge={papero === null ? null : gt("saved by {name}", { name: papero })}
            />
          );
        })
      )}
    </View>
  );
}

/** One line at the end of today's journal, the way Alek Notes' inbox works. */
function QuickCapture(props: { readonly environmentId: EnvironmentId; readonly today: string }) {
  const gt = useGT();
  const [text, setText] = useState("");
  const { body, ready, save } = useNoteBody(props.environmentId, dailyNotePath(props.today));
  const submit = () => {
    // Before today's body arrives, appending would replace the day with this one line.
    if (text.trim() === "" || !ready) return;
    setText("");
    void save(appendDailyBlock(body === "" ? undefined : body, props.today, text));
  };
  return (
    <TextInput
      value={text}
      onChangeText={setText}
      onSubmitEditing={submit}
      submitBehavior="submit"
      returnKeyType="done"
      placeholder={gt("Write something in today's journal")}
      accessibilityLabel={gt("Quick capture")}
      className="min-h-11 rounded-xl bg-subtle px-3.5 py-2.5 text-base text-foreground"
    />
  );
}

/** Oggi: capture, then today's journal and the days before it, newest first. */
export function NotesToday(props: {
  readonly environmentId: EnvironmentId;
  readonly index: ReadonlyMap<string, QuackNoteMeta>;
}) {
  const gt = useGT();
  const [today] = useState(() => romeDayId(Date.now()));
  const [shown, setShown] = useState(PAGE);
  const days = [
    today,
    ...[...props.index.keys()]
      .map(dailyNoteDay)
      .filter((day): day is string => day !== null && day < today)
      .sort()
      .reverse(),
  ];
  return (
    <View className="gap-1 px-5">
      <QuickCapture environmentId={props.environmentId} today={today} />
      {days.slice(0, shown).map((day) => (
        <DailyDay
          key={day}
          environmentId={props.environmentId}
          day={day}
          today={day === today}
          index={props.index}
        />
      ))}
      {days.length > shown ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => setShown(shown + PAGE)}
          className="items-center py-5"
        >
          <Text className="text-sm text-primary">{gt("Show earlier days")}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
