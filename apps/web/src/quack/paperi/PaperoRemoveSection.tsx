// Adapted from Up.computer (MIT), packages/tasks-web/src/bots/BotPage.tsx (Remove section and dialog)
import type { EnvironmentId, Papero } from "@t3tools/contracts";
import { useNavigate } from "@tanstack/react-router";
import { useGT } from "gt-react";
import { useState } from "react";

import { SettingsRow, SettingsSection } from "~/components/settings/settingsLayout";
import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogPopup,
  AlertDialogTitle,
} from "~/components/ui/alert-dialog";
import { Button } from "~/components/ui/button";
import { useAtomCommand } from "~/state/use-atom-command";
import { quackEnvironment } from "../state";
import { usePaperoMemory } from "./PaperoMemorySection";

export function PaperoRemoveSection({
  environmentId,
  papero,
  beforeRemove,
  onRemoveFailed,
}: {
  readonly environmentId: EnvironmentId;
  readonly papero: Papero;
  /** Stops the page's autosave; resolves once a save already sent has settled. */
  readonly beforeRemove: () => Promise<void>;
  readonly onRemoveFailed: () => void;
}) {
  const gt = useGT();
  const navigate = useNavigate();
  const remove = useAtomCommand(quackEnvironment.removePapero);
  const memories = usePaperoMemory(environmentId, papero)?.length ?? 0;
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setConfirming(false);
    setBusy(true);
    await beforeRemove();
    const result = await remove({ environmentId, input: { id: papero.id } });
    setBusy(false);
    if (result._tag === "Success") void navigate({ to: "/" });
    else onRemoveFailed();
  };
  return (
    <>
      <SettingsSection title={gt("Remove", { $context: "settings section that removes a Papero" })}>
        <SettingsRow
          title={gt("Remove Papero")}
          description={gt("Deletes the Papero and its memory.")}
          control={
            <Button
              variant="destructive-outline"
              size="sm"
              disabled={busy}
              onClick={() => setConfirming(true)}
            >
              {gt("Remove", { $context: "button that removes a Papero" })}
            </Button>
          }
        />
      </SettingsSection>
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogPopup>
          <AlertDialogHeader>
            <AlertDialogTitle>{gt("Delete Papero and its memory?")}</AlertDialogTitle>
            <AlertDialogDescription>
              {gt(
                "Deleting {name} also deletes its {count, plural, one {# memory} other {# memories}}.",
                { name: papero.name, count: memories },
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="outline" />}>
              {gt("Cancel")}
            </AlertDialogClose>
            <Button variant="destructive" onClick={() => void run()}>
              {gt("Delete")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogPopup>
      </AlertDialog>
    </>
  );
}
