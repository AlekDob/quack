import { T, useGT } from "gt-react";

import {
  Dialog,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "~/components/ui/dialog";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { cn } from "~/lib/utils";
import { DuckAvatar, type DuckAvatarSize } from "./DuckAvatar";
import { syncDuckNameQuietly } from "./duckBrainFiles";
import { useDuckEnvironmentId } from "./useDuckEnvironmentId";
import { DUCK_IDS, duckDisplayName, duckImageUrl, useDuckPrefs } from "./duckPrefs";

/** Edits apply live: the preview and every other duck reads the same stored prefs. */
export function DuckCustomizer({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            <T>Your duck</T>
          </DialogTitle>
        </DialogHeader>
        <DialogPanel>
          <DuckCustomizerFields />
        </DialogPanel>
      </DialogPopup>
    </Dialog>
  );
}

/** Preview, name and duck picker; shared by the dialog, Settings > Papero and onboarding. */
export function DuckCustomizerFields({
  avatarSize = "preview",
  syncNameOnBlur = true,
}: {
  avatarSize?: DuckAvatarSize;
  // Onboarding passes false: opening the brain creates the scratch project, and the home
  // page then jumps to a draft, unmounting onboarding before "Next".
  syncNameOnBlur?: boolean;
}) {
  const [prefs, setPrefs] = useDuckPrefs();
  const environmentId = useDuckEnvironmentId();
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col items-center gap-2">
        <DuckAvatar size={avatarSize} />
        <span className="font-medium text-lg">{duckDisplayName(prefs)}</span>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="duck-name">
          <T>Name</T>
        </Label>
        <Input
          id="duck-name"
          maxLength={16}
          value={prefs.name}
          onChange={(event) => setPrefs((current) => ({ ...current, name: event.target.value }))}
          // The brain files carry the name; rewriting them once per edit, not per keystroke.
          onBlur={() => {
            if (syncNameOnBlur) syncDuckNameQuietly(environmentId, duckDisplayName(prefs));
          }}
        />
      </div>
      <DuckPicker />
    </div>
  );
}

/** One button per shipped duck avatar; the pressed one is the person's duck. */
function DuckPicker() {
  const gt = useGT();
  const [prefs, setPrefs] = useDuckPrefs();
  return (
    <div className="flex flex-col gap-1.5">
      <span className="font-medium text-sm">
        <T>Pick your duck</T>
      </span>
      <div className="grid grid-cols-6 gap-2">
        {DUCK_IDS.map((duck, index) => (
          <button
            key={duck}
            type="button"
            aria-label={gt("Duck {number}", { number: index + 1 })}
            aria-pressed={prefs.duck === duck}
            onClick={() => setPrefs((current) => ({ ...current, duck }))}
            className={cn(
              "aspect-square cursor-pointer overflow-hidden rounded-lg border border-border outline-hidden focus-visible:border-2 focus-visible:border-ring",
              prefs.duck === duck && "border-2 border-foreground",
            )}
          >
            <img
              alt=""
              draggable={false}
              loading="lazy"
              src={duckImageUrl(duck)}
              className="size-full object-cover"
            />
          </button>
        ))}
      </div>
    </div>
  );
}
