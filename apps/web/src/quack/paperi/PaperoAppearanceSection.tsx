// Adapted from Up.computer (MIT), packages/tasks-web/src/bots/BotPage.tsx (Appearance section, Tile)
import { useGT } from "gt-react";
import { DicesIcon } from "lucide-react";

import { SettingsRow, SettingsSection } from "~/components/settings/settingsLayout";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Tooltip, TooltipPopup, TooltipTrigger } from "~/components/ui/tooltip";
import { DUCK_IDS } from "~/duck/duckPrefs";
import { cn } from "~/lib/utils";
import { DuckImage } from "../PaperoDuck";

export const randomDuck = () => DUCK_IDS[Math.floor(Math.random() * DUCK_IDS.length)] ?? "duck1";

/** Our ducks stand in for Up's shape, color and accessory builder: one pick, one picture. */
export function PaperoAppearanceSection({
  name,
  onNameChange,
  onNameBlur,
  duck,
  onDuckChange,
}: {
  readonly name: string;
  readonly onNameChange: (name: string) => void;
  readonly onNameBlur: () => void;
  readonly duck: string;
  readonly onDuckChange: (duck: string) => void;
}) {
  const gt = useGT();
  return (
    <SettingsSection title={gt("Appearance")}>
      <div className="relative flex flex-col items-center gap-2 px-3 pt-6 pb-4 sm:px-4">
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                type="button"
                size="icon"
                variant="ghost-muted"
                className="absolute top-3 right-3"
                aria-label={gt("Randomize duck")}
                onClick={() => onDuckChange(randomDuck())}
              >
                <DicesIcon />
              </Button>
            }
          />
          <TooltipPopup side="top">{gt("Randomize duck")}</TooltipPopup>
        </Tooltip>
        <DuckImage duck={duck} className="size-30 rounded-2xl" />
        <div className="w-full max-w-sm text-lg font-semibold [&_input]:text-center">
          <Input
            unstyled
            aria-label={gt("Name")}
            placeholder={gt("Name")}
            value={name}
            maxLength={80}
            aria-invalid={name.trim() === ""}
            onChange={(event) => onNameChange(event.target.value)}
            onBlur={onNameBlur}
          />
        </div>
      </div>
      <SettingsRow title={gt("Duck")}>
        <div role="group" aria-label={gt("Duck")} className="flex flex-wrap gap-1 pt-2 pb-2">
          {DUCK_IDS.map((id) => (
            <button
              key={id}
              type="button"
              aria-label={id}
              aria-pressed={duck === id}
              className={cn(
                "flex size-12 items-center justify-center rounded-md border border-transparent outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                duck === id && "border-border bg-accent",
              )}
              onClick={() => onDuckChange(id)}
            >
              <DuckImage duck={id} className="size-10" />
            </button>
          ))}
        </div>
      </SettingsRow>
    </SettingsSection>
  );
}
