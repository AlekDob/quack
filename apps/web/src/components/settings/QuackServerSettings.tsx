import { T, useGT } from "gt-react";

import { updateClientSettings, useClientSettings } from "../../hooks/useSettings";
import { useEnvironments, usePrimaryEnvironmentId } from "../../state/environments";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { SettingsRow } from "./settingsLayout";
import { useSearchableSetting } from "./settingsSearch";

// Select value for "no choice": Quack follows the primary environment.
const PRIMARY_VALUE = "primary";

/** Which connected environment holds this device's Paperi, tasks, calendar and notes. */
export function QuackServerSettingsRow() {
  const gt = useGT();
  const setting = useSearchableSetting();
  const { environments } = useEnvironments();
  const primaryId = usePrimaryEnvironmentId();
  // The saved choice, not the resolved one: a server still connecting must not read as "primary".
  const savedId = useClientSettings((settings) => settings.quackEnvironmentId);
  const chosen =
    savedId === null ||
    savedId === primaryId ||
    !environments.some((environment) => environment.environmentId === savedId)
      ? PRIMARY_VALUE
      : savedId;
  // Nothing to choose with a single environment.
  if (environments.length < 2) return null;
  const labelOf = (value: string) =>
    value === PRIMARY_VALUE
      ? gt`This device (primary)`
      : (environments.find((environment) => environment.environmentId === value)?.label ?? value);

  return (
    <SettingsRow
      {...setting("quack-server")}
      devicePreference
      description={<T>Where agents, tasks, calendar and notes are stored. Saved on this device.</T>}
      control={
        <Select
          value={chosen}
          onValueChange={(value) => {
            if (!value) return;
            void updateClientSettings({
              quackEnvironmentId: value === PRIMARY_VALUE ? null : value,
            });
          }}
        >
          <SelectTrigger size="sm" className="w-full sm:w-48" aria-label={gt`Quack server`}>
            <SelectValue>{labelOf(chosen)}</SelectValue>
          </SelectTrigger>
          <SelectPopup align="end" alignItemWithTrigger={false}>
            <SelectItem hideIndicator value={PRIMARY_VALUE}>
              {labelOf(PRIMARY_VALUE)}
            </SelectItem>
            {environments
              .filter((environment) => environment.environmentId !== primaryId)
              .map((environment) => (
                <SelectItem
                  hideIndicator
                  key={environment.environmentId}
                  value={environment.environmentId}
                >
                  {environment.label}
                </SelectItem>
              ))}
          </SelectPopup>
        </Select>
      }
    />
  );
}
