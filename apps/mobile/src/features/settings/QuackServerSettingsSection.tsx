import { useAtomValue } from "@effect/atom-react";
import { useGT } from "gt-react-native";
import { AsyncResult } from "effect/reactivity";

import { ListChoiceRow as SettingsChoiceRow } from "../../components/ui/ListChoiceRow";
import { useEnvironments } from "../../state/environments";
import { mobilePreferencesAtom, saveMobilePreferences } from "../../state/preferences";
import { useQuackEnvironmentId } from "../../state/quack";
import { useAtomCommand } from "../../state/use-atom-command";
import { SettingsSection } from "./components/SettingsSection";

/** Picks the linked server that holds this phone's Paperi, tasks, calendar and notes. */
export function QuackServerSettingsSection() {
  const gt = useGT();
  const { environments } = useEnvironments();
  const activeId = useQuackEnvironmentId();
  const preferencesResult = useAtomValue(mobilePreferencesAtom);
  const savePreferences = useAtomCommand(saveMobilePreferences);
  const ready = AsyncResult.isSuccess(preferencesResult) && !preferencesResult.waiting;
  if (environments.length < 2) return null;

  return (
    <SettingsSection title={gt("Quack server")}>
      {environments.map((environment, index) => (
        <SettingsChoiceRow
          key={environment.environmentId}
          label={environment.label}
          selected={activeId === environment.environmentId}
          separated={index > 0}
          disabled={!ready}
          onPress={() => {
            void savePreferences({ quackEnvironmentId: environment.environmentId });
          }}
        />
      ))}
    </SettingsSection>
  );
}
