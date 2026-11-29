import { T, Var } from "gt-react";
import { useEffect, useState } from "react";

import { InlineButton } from "~/components/ui/button";
import { DuckAvatar } from "./DuckAvatar";
import { DuckCustomizer } from "./DuckCustomizer";
import { syncDuckBrainQuietly } from "./duckBrainFiles";
import { duckDisplayName, useDuckPrefs } from "./duckPrefs";
import { useDuckEnvironmentId } from "./useDuckEnvironmentId";

let brainSyncedThisSession = false;

/** The first project-less chat of a session refreshes the duck's brain files in the scratch root. */
function useSyncDuckBrainOnce(scratch: boolean) {
  const environmentId = useDuckEnvironmentId();
  const [prefs] = useDuckPrefs();
  const name = duckDisplayName(prefs);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- writes the duck's brain files on the server once per app session
  useEffect(() => {
    if (!scratch || environmentId === null || brainSyncedThisSession) return;
    // Set while in flight to avoid a double sync; a failure lets the next scratch chat retry.
    brainSyncedThisSession = true;
    void syncDuckBrainQuietly(environmentId, name).then((ok) => {
      brainSyncedThisSession = ok;
    });
  }, [scratch, environmentId, name]);
}

/** The duck above the new-thread heading, with the way into its customizer. */
export function DuckHero({ scratch }: { scratch: boolean }) {
  const [customizerOpen, setCustomizerOpen] = useState(false);
  useSyncDuckBrainOnce(scratch);
  return (
    <>
      <div className="pointer-events-auto mb-3 flex flex-col items-center gap-1">
        <DuckAvatar size="hero" />
        <InlineButton tone="muted" onClick={() => setCustomizerOpen(true)}>
          <T>Customize</T>
        </InlineButton>
      </div>
      <DuckCustomizer open={customizerOpen} onOpenChange={setCustomizerOpen} />
    </>
  );
}

/** The no-project heading: the duck introduces itself. */
export function DuckGreeting() {
  const [prefs] = useDuckPrefs();
  return (
    <T>
      Hi, I'm <Var>{duckDisplayName(prefs)}</Var>. Where do we start?
    </T>
  );
}
