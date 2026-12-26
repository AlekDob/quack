// Adapted from Up.computer (MIT), packages/tasks-web/src/bots/BotPage.tsx (Remove section and dialog)
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { Papero } from "@t3tools/contracts/quack/paperi";
import { useNavigate } from "@tanstack/react-router";
import { part, plural, useGT } from "gt-react";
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
      <SettingsSection title={gt({ context: "settings section that removes a duck" })`Remove`}>
        <SettingsRow
          title={gt`Remove duck`}
          description={gt`Deletes the duck and its memory.`}
          control={
            <Button
              variant="destructive-outline"
              size="sm"
              disabled={busy}
              onClick={() => setConfirming(true)}
            >
              {gt({ context: "button that removes a duck" })`Remove`}
            </Button>
          }
        />
      </SettingsSection>
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogPopup>
          <AlertDialogHeader>
            <AlertDialogTitle>{gt`Delete duck and its memory?`}</AlertDialogTitle>
            <AlertDialogDescription>
              {gt`Deleting ${{ name: papero.name }} also deletes its ${plural({ count: memories }, { one: part`${{ count: memories }} memory`, other: part`${{ count: memories }} memories` })}.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="outline" />}>{gt`Cancel`}</AlertDialogClose>
            <Button variant="destructive" onClick={() => void run()}>
              {gt`Delete`}
            </Button>
          </AlertDialogFooter>
        </AlertDialogPopup>
      </AlertDialog>
    </>
  );
}
