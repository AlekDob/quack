import { T, useGT } from "gt-react";
import { type ReactNode, useState } from "react";

import { Button } from "~/components/ui/button";
import { EmptyDescription, EmptyHeader, EmptyTitle } from "~/components/ui/empty";
import { Label } from "~/components/ui/label";
import { Textarea } from "~/components/ui/textarea";
import { syncDuckBrainQuietly } from "./duckBrainFiles";
import { DuckCustomizerFields } from "./DuckCustomizer";
import { type DuckPrefs, duckDisplayName, isDuckOnboarded, useDuckPrefs } from "./duckPrefs";
import { useDuckEnvironmentId } from "./useDuckEnvironmentId";

/** First launch meets the duck before the welcome; afterwards it renders the welcome as is. */
export function DuckOnboardingGate({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const [prefs] = useDuckPrefs();
  return <div className={className}>{isDuckOnboarded(prefs) ? children : <DuckOnboarding />}</div>;
}

function DuckOnboarding() {
  const [prefs, setPrefs] = useDuckPrefs();
  const environmentId = useDuckEnvironmentId();
  const [about, setAbout] = useState("");
  // The text is queued in the prefs first, so it survives a server that is not reachable yet:
  // whichever sync succeeds next appends it to USER.md.
  const finish = () => {
    setPrefs((current) => queueAbout({ ...current, onboarded: true }, about));
    void syncDuckBrainQuietly(environmentId, duckDisplayName(prefs));
  };
  return (
    <div className="flex flex-col items-center gap-6">
      <OnboardingHeader />
      <div className="flex w-full flex-col gap-5 text-left">
        <DuckCustomizerFields avatarSize="hero" syncNameOnBlur={false} />
        <AboutField value={about} onChange={setAbout} />
      </div>
      <Button size="sm" onClick={finish}>
        <T>Next</T>
      </Button>
    </div>
  );
}

function AboutField(props: { value: string; onChange: (value: string) => void }) {
  const gt = useGT();
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor="duck-about">
        <T>Two lines about you (optional)</T>
      </Label>
      <Textarea
        id="duck-about"
        rows={2}
        maxLength={500}
        placeholder={gt("E.g. I'm a teacher and I want to make a website for my class.")}
        value={props.value}
        onChange={(event) => props.onChange(event.target.value)}
      />
    </div>
  );
}

function queueAbout(prefs: DuckPrefs, about: string): DuckPrefs {
  const pendingAbout = about.trim();
  return pendingAbout === "" ? prefs : { ...prefs, pendingAbout };
}

function OnboardingHeader() {
  return (
    <EmptyHeader className="max-w-none">
      <EmptyTitle>
        <T>Create your duck</T>
      </EmptyTitle>
      <EmptyDescription>
        <T>Your companion for chats without a project. You can change it later in Settings.</T>
      </EmptyDescription>
    </EmptyHeader>
  );
}
