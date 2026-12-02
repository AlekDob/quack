import {
  PAPERO_MEMORY_LIMIT,
  paperoMemoryContext,
  type EnvironmentId,
  type Papero,
  type PaperoMemory,
} from "@t3tools/contracts";
import { useGT } from "gt-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { RelativeTime } from "../../../components/RelativeTime";
import { AppText as Text, AppTextInput } from "../../../components/ui/AppText";
import { Button } from "../../../components/ui/Button";
import { ControlPill } from "../../../components/ui/ControlPill";
import * as Dialog from "../../../components/ui/Dialog";
import { ListSection } from "../../../components/ui/ListSection";
import { cn } from "../../../lib/cn";
import { uuidv4 } from "../../../lib/uuid";
import { useEnvironmentQuery } from "../../../state/query";
import { quackEnvironment } from "../../../state/quack";
import { useAtomCommand } from "../../../state/use-atom-command";
import { QuackSkeleton } from "../QuackSkeleton";

/** The Papero's memory, null until the first read returns. */
export function usePaperoMemory(environmentId: EnvironmentId, papero: Papero) {
  const query = useEnvironmentQuery(
    quackEnvironment.paperoMemory({ environmentId, input: { id: papero.id } }),
  );
  return query.data?.entries ?? null;
}

function useMemoryActions(environmentId: EnvironmentId, papero: Papero) {
  const gt = useGT();
  const remember = useAtomCommand(quackEnvironment.rememberForPapero);
  const forget = useAtomCommand(quackEnvironment.forgetForPapero);
  const save = (id: string, text: string) =>
    void remember({ environmentId, input: { paperoId: papero.id, id, text } });
  const confirmForget = (entry: PaperoMemory) =>
    Dialog.confirm({
      title: gt("Delete this memory?"),
      message: entry.text.length > 200 ? `${entry.text.slice(0, 199)}…` : entry.text,
      confirmText: gt("Delete"),
      destructive: true,
      onConfirm: () => void forget({ environmentId, input: { paperoId: papero.id, id: entry.id } }),
    });
  const edit = (entry: PaperoMemory) =>
    Dialog.prompt({
      title: gt("Edit memory"),
      initialValue: entry.text,
      confirmText: gt("Save"),
      onConfirm: (text) => {
        const fact = text.trim();
        if (fact !== "" && fact !== entry.text) save(entry.id, fact);
      },
    });
  return { add: (text: string) => save(`user-${uuidv4().slice(0, 8)}`, text), confirmForget, edit };
}

export function PaperoMemorySection(props: {
  readonly environmentId: EnvironmentId;
  readonly papero: Papero;
}) {
  const gt = useGT();
  const entries = usePaperoMemory(props.environmentId, props.papero);
  const actions = useMemoryActions(props.environmentId, props.papero);
  // The same selection the server makes for the chat, so the marks match its context.
  const context = paperoMemoryContext(entries ?? []);
  const inContext = new Set(context.selected.map((entry) => entry.id));
  return (
    <ListSection
      title={gt("Memory")}
      footer={gt(
        "Up to {limit} facts the Papero saves in its chat. The chat's context holds what fits, your facts first, and the Papero reads the rest when needed. It cannot change or forget facts you wrote.",
        { limit: PAPERO_MEMORY_LIMIT },
      )}
    >
      {entries === null ? (
        <QuackSkeleton label={gt("Loading the memory")} rows={2} />
      ) : entries.length === 0 ? (
        <Text className="px-4 py-3 text-sm text-foreground-muted">
          {gt("No memories yet. Add one below, or say “Remember: …” in the chat.")}
        </Text>
      ) : (
        context.entries.map((entry) => (
          <MemoryEntry
            key={`${entry.id}:${entry.updatedAt}`}
            entry={entry}
            inContext={inContext.has(entry.id)}
            onEdit={() => actions.edit(entry)}
            onDelete={() => actions.confirmForget(entry)}
          />
        ))
      )}
      <MemoryAddField onAdd={actions.add} />
    </ListSection>
  );
}

/** One fact: tap to edit, the cross to forget. Facts past the context budget read muted. */
function MemoryEntry(props: {
  readonly entry: PaperoMemory;
  readonly inContext: boolean;
  readonly onEdit: () => void;
  readonly onDelete: () => void;
}) {
  const gt = useGT();
  const { entry } = props;
  return (
    <View className="flex-row items-start gap-3 border-b border-border-subtle px-4 py-2.5">
      <Pressable
        accessibilityRole="button"
        accessibilityHint={gt("Edits this memory")}
        className="min-w-0 flex-1 gap-0.5 active:opacity-60"
        onPress={props.onEdit}
      >
        <Text
          className={cn("text-sm", props.inContext ? "text-foreground" : "text-foreground-muted")}
        >
          {entry.text}
        </Text>
        <Text className="text-xs text-foreground-muted" numberOfLines={1}>
          {entry.owner === "user" ? gt("You") : gt("Papero")} ·{" "}
          <RelativeTime timestamp={entry.updatedAt} />
        </Text>
      </Pressable>
      <ControlPill icon="xmark" accessibilityLabel={gt("Delete memory")} onPress={props.onDelete} />
    </View>
  );
}

function MemoryAddField(props: { readonly onAdd: (text: string) => void }) {
  const gt = useGT();
  const [text, setText] = useState("");
  const submit = () => {
    const fact = text.trim();
    if (fact === "") return;
    setText("");
    props.onAdd(fact);
  };
  return (
    <View className="flex-row items-center gap-2 px-4 py-3">
      <AppTextInput
        className="flex-1"
        value={text}
        onChangeText={setText}
        onSubmitEditing={submit}
        returnKeyType="done"
        placeholder={gt("A fact the Papero should always know")}
        accessibilityLabel={gt("New memory")}
        maxLength={2000}
      />
      <Button label={gt("Add")} size="compact" disabled={text.trim() === ""} onPress={submit} />
    </View>
  );
}
