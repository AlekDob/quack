import type { EnvironmentId } from "@t3tools/contracts";
import { T, useGT } from "gt-react";
import { useEffect, useEffectEvent, useState } from "react";

import { SettingsPageContainer, SettingsSection } from "~/components/settings/settingsLayout";
import { ArchiveView, BrainFileSection, SkillsSection } from "./DuckBrainEditors";
import { DUCK_MEMORY_FILE, DUCK_PERSONA_FILE, DUCK_USER_FILE } from "./duckBrain";
import { type DuckBrainTarget, syncDuckBrain } from "./duckBrainFiles";
import { DuckCustomizerFields } from "./DuckCustomizer";
import { duckDisplayName, useDuckPrefs } from "./duckPrefs";
import { useDuckEnvironmentId } from "./useDuckEnvironmentId";

type BrainState = DuckBrainTarget | "loading" | "unavailable";

/** Opening the page refreshes the brain files, then every section reads from the same root. */
function useDuckBrainTarget(): BrainState {
  const environmentId = useDuckEnvironmentId();
  const [prefs] = useDuckPrefs();
  const name = duckDisplayName(prefs);
  const [state, setState] = useState<BrainState>("loading");
  // The name is synced on blur by the customizer; a keystroke must not reopen the brain.
  const sync = useEffectEvent((id: EnvironmentId) => syncDuckBrain(id, name));
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- syncs the duck's brain files on the server when the page opens
  useEffect(() => {
    if (environmentId === null) return;
    let current = true;
    sync(environmentId)
      .then((target) => current && setState(target))
      .catch((error: unknown) => {
        console.warn("[duck] Could not sync the duck's brain files.", error);
        if (current) setState("unavailable");
      });
    return () => {
      current = false;
    };
  }, [environmentId]);
  return environmentId === null ? "unavailable" : state;
}

export function DuckSettingsPanel() {
  const gt = useGT();
  const brain = useDuckBrainTarget();
  const target = typeof brain === "string" ? null : brain;
  return (
    <SettingsPageContainer>
      <SettingsSection title={gt("Look", { $context: "the duck's appearance" })}>
        <div className="px-4 py-4">
          <DuckCustomizerFields />
        </div>
      </SettingsSection>
      {brain === "unavailable" ? (
        <p className="px-4 text-muted-foreground text-sm">
          <T>
            Your duck's memory is not available right now. Start a chat without a project, then come
            back here.
          </T>
        </p>
      ) : (
        <DuckBrainSections target={target} />
      )}
    </SettingsPageContainer>
  );
}

function DuckBrainSections({ target }: { target: DuckBrainTarget | null }) {
  const gt = useGT();
  return (
    <>
      <BrainFileSection
        target={target}
        relativePath={DUCK_PERSONA_FILE}
        title={gt("Who your duck is")}
        help={gt(
          "How your duck talks and behaves in chats without a project. Only you write this.",
        )}
      />
      <BrainFileSection
        target={target}
        relativePath={DUCK_USER_FILE}
        title={gt("What your duck knows about you")}
        help={gt("Your duck adds what it learns about you. You can correct it whenever you want.")}
        counter
      />
      <BrainFileSection
        target={target}
        relativePath={DUCK_MEMORY_FILE}
        title={gt("Memory", { $context: "the duck's notes" })}
        help={gt(
          "Your duck updates it on its own when it learns something. You can correct it whenever you want.",
        )}
        counter
      >
        <ArchiveView target={target} />
      </BrainFileSection>
      <SkillsSection target={target} />
    </>
  );
}
