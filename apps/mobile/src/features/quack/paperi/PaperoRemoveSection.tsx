import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { Papero } from "@t3tools/contracts/quack/paperi";
import { part, plural, useGT } from "gt-react-native";
import { useState } from "react";
import { View } from "react-native";

import { Button } from "../../../components/ui/Button";
import * as Dialog from "../../../components/ui/Dialog";
import { ListSection } from "../../../components/ui/ListSection";
import { quackEnvironment } from "../../../state/quack";
import { useAtomCommand } from "../../../state/use-atom-command";
import { usePaperoMemory } from "./PaperoMemorySection";

export function PaperoRemoveSection(props: {
  readonly environmentId: EnvironmentId;
  readonly papero: Papero;
  /** Stops the page's autosave; resolves once a save already sent has settled. */
  readonly beforeRemove: () => Promise<void>;
  readonly onRemoveFailed: () => void;
  readonly onRemoved: () => void;
}) {
  const gt = useGT();
  const remove = useAtomCommand(quackEnvironment.removePapero);
  const memories = usePaperoMemory(props.environmentId, props.papero)?.length ?? 0;
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    await props.beforeRemove();
    const result = await remove({
      environmentId: props.environmentId,
      input: { id: props.papero.id },
    });
    setBusy(false);
    if (result._tag === "Success") props.onRemoved();
    else props.onRemoveFailed();
  };
  const confirm = () =>
    Dialog.confirm({
      title: gt`Delete duck and its memory?`,
      message: gt`Deleting ${{ name: props.papero.name }} also deletes its ${plural(
        { count: memories },
        { one: part`${{ count: memories }} memory`, other: part`${{ count: memories }} memories` },
      )}.`,
      confirmText: gt`Delete`,
      destructive: true,
      onConfirm: () => void run(),
    });
  return (
    <ListSection
      title={gt({ context: "settings section that removes a duck" })`Remove`}
      footer={gt`Deletes the duck and its memory.`}
    >
      <View className="p-3">
        <Button
          label={gt`Remove duck`}
          tone="danger"
          loading={busy}
          disabled={busy}
          onPress={confirm}
        />
      </View>
    </ListSection>
  );
}
