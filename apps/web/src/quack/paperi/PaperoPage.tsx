// Adapted from Up.computer (MIT), packages/tasks-web/src/bots/BotPage.tsx (BotRoute, BotForm)
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import {
  DEFAULT_RUNTIME_MODE,
  type EnvironmentId,
  type ModelSelection,
  type Papero,
  type ProjectId,
  type RuntimeMode,
} from "@t3tools/contracts";
import { useCanGoBack, useNavigate, useSearch } from "@tanstack/react-router";
import { useGT } from "gt-react";
import { ArrowLeftIcon } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

import { SettingsRow, SettingsSection } from "~/components/settings/settingsLayout";
import { WorkspaceBreadcrumb, WorkspaceBreadcrumbItem } from "~/components/WorkspaceBreadcrumb";
import { WorkspacePageContainer } from "~/components/WorkspacePageContainer";
import { WorkspacePageHeader } from "~/components/WorkspacePageHeader";
import { Button } from "~/components/ui/button";
import { SidebarInset } from "~/components/ui/sidebar";
import { Skeleton } from "~/components/ui/skeleton";
import { Textarea } from "~/components/ui/textarea";
import { isElectron } from "~/env";
import { useThreadShell, waitForThreadShell } from "~/state/entities";
import { threadEnvironment } from "~/state/threads";
import { useAtomCommand } from "~/state/use-atom-command";
import { useOrchestrationCommand } from "~/state/use-orchestration-command";
import { isQuackServerOff, LocalServerOff } from "../LocalServerOff";
import { paperoDuckId } from "../PaperoDuck";
import { quackEnvironment, usePaperi, useQuackEnvironmentId } from "../state";
import { usePaperoDefaults } from "../usePaperoDefaults";
import { PaperoAppearanceSection, randomDuck } from "./PaperoAppearanceSection";
import { PaperoModelSection, PaperoProjectSection } from "./PaperoModelSection";
import { PaperoRemoveSection } from "./PaperoRemoveSection";
import { PaperoMemorySection } from "./PaperoMemorySection";
import { useAutosave } from "./paperoAutosave";

export interface PaperiSearch {
  readonly id?: string;
}

/** `/paperi`: one Papero's page. `id` opens a saved Papero; without it the page creates one. */
export function PaperoPage() {
  const gt = useGT();
  const { id } = useSearch({ from: "/_chat/paperi" });
  const environmentId = useQuackEnvironmentId();
  const { paperi } = usePaperi(environmentId);
  const navigate = useNavigate();
  const canGoBack = useCanGoBack();
  const back = () => {
    if (canGoBack) window.history.back();
    else void navigate({ to: "/" });
  };
  if (isQuackServerOff(environmentId)) {
    return (
      <PaperoPageFrame title={gt("Papero")} onBack={back}>
        <LocalServerOff className="py-6 text-sm text-muted-foreground" />
      </PaperoPageFrame>
    );
  }
  if (environmentId === null || (id !== undefined && paperi === null)) {
    return (
      <PaperoPageFrame title={gt("Papero")} onBack={back}>
        <div role="status" aria-label={gt("Loading the Papero")} className="grid gap-6">
          <Skeleton className="h-64 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      </PaperoPageFrame>
    );
  }
  if (id === undefined) return <NewPapero environmentId={environmentId} onBack={back} />;
  const papero = paperi?.find((item) => item.id === id);
  if (!papero) {
    return (
      <PaperoPageFrame title={gt("Papero")} onBack={back}>
        <p className="py-6 text-sm text-muted-foreground">{gt("This Papero no longer exists.")}</p>
      </PaperoPageFrame>
    );
  }
  return (
    <SavedPapero key={papero.id} environmentId={environmentId} papero={papero} onBack={back} />
  );
}

function PaperoPageFrame({
  title,
  onBack,
  action,
  children,
}: {
  readonly title: string;
  readonly onBack: () => void;
  readonly action?: ReactNode;
  readonly children: ReactNode;
}) {
  const gt = useGT();
  return (
    <SidebarInset className="h-dvh min-h-0 overflow-hidden overscroll-y-none">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-background">
        <WorkspacePageHeader electron={isElectron} className="relative bg-background">
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={gt("Back")}
            className="[-webkit-app-region:no-drag]"
            onClick={onBack}
          >
            <ArrowLeftIcon />
          </Button>
          <WorkspaceBreadcrumb ariaLabel={title}>
            <WorkspaceBreadcrumbItem current>
              <h1 className="truncate">{title}</h1>
            </WorkspaceBreadcrumbItem>
          </WorkspaceBreadcrumb>
          <div className="min-w-0 flex-1" />
          <div className="flex items-center gap-1 [-webkit-app-region:no-drag]">{action}</div>
        </WorkspacePageHeader>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <WorkspacePageContainer>{children}</WorkspacePageContainer>
        </div>
      </div>
    </SidebarInset>
  );
}

function InstructionsSection(props: {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly onBlur?: () => void;
}) {
  const gt = useGT();
  return (
    <SettingsSection title={gt("Instructions")} hideTitle>
      <SettingsRow title={gt("Instructions")}>
        <div className="pt-1 pb-2 text-sm text-foreground [&_textarea]:resize-none [&_textarea]:px-0">
          <Textarea
            unstyled
            aria-label={gt("Instructions")}
            placeholder={gt(
              "What the Papero does and how. For example: you help me answer emails, short and friendly.",
            )}
            value={props.value}
            maxLength={20_000}
            onChange={(event) => props.onChange(event.target.value)}
            onBlur={props.onBlur}
          />
        </div>
      </SettingsRow>
    </SettingsSection>
  );
}

function NewPapero({
  environmentId,
  onBack,
}: {
  readonly environmentId: EnvironmentId;
  readonly onBack: () => void;
}) {
  const gt = useGT();
  const navigate = useNavigate();
  const defaults = usePaperoDefaults(environmentId);
  const create = useAtomCommand(quackEnvironment.createPapero);
  const [name, setName] = useState(() => gt("New Papero"));
  const [instructions, setInstructions] = useState("");
  const [duck, setDuck] = useState(randomDuck);
  const [projectId, setProjectId] = useState<ProjectId | null>(null);
  const [override, setSelection] = useState<ModelSelection | null>(null);
  const [mode, setMode] = useState<RuntimeMode | null>(null);
  const [busy, setBusy] = useState(false);
  const selection = override ?? defaults.modelSelection;
  const runtimeMode = mode ?? defaults.runtimeMode;
  const ready = name.trim() !== "" && selection !== null && !busy;
  const submit = async () => {
    if (!ready) return;
    setBusy(true);
    const result = await create({
      environmentId,
      input: {
        name: name.trim(),
        instructions,
        duck,
        ...(projectId === null ? {} : { projectId }),
        modelSelection: selection,
        runtimeMode,
      },
    });
    setBusy(false);
    if (result._tag !== "Success") return;
    const papero = result.value;
    const chat = await waitForThreadShell(scopeThreadRef(environmentId, papero.threadId));
    await navigate(
      chat
        ? { to: "/$environmentId/$threadId", params: { environmentId, threadId: papero.threadId } }
        : { to: "/paperi", search: { id: papero.id } },
    );
  };
  return (
    <PaperoPageFrame
      title={gt("New Papero")}
      onBack={onBack}
      action={
        <Button size="sm" disabled={!ready} onClick={() => void submit()}>
          {busy ? gt("Creating…") : gt("Create Papero")}
        </Button>
      }
    >
      <PaperoAppearanceSection
        name={name}
        onNameChange={setName}
        onNameBlur={() => {}}
        duck={duck}
        onDuckChange={setDuck}
      />
      <InstructionsSection value={instructions} onChange={setInstructions} />
      <PaperoModelSection
        environmentId={environmentId}
        selection={selection}
        onSelectionChange={setSelection}
        runtimeMode={runtimeMode}
        onRuntimeModeChange={setMode}
        disabled={busy}
      />
      <PaperoProjectSection
        environmentId={environmentId}
        value={projectId}
        onChange={setProjectId}
      />
    </PaperoPageFrame>
  );
}

function SavedPapero({
  environmentId,
  papero,
  onBack,
}: {
  readonly environmentId: EnvironmentId;
  readonly papero: Papero;
  readonly onBack: () => void;
}) {
  const gt = useGT();
  const navigate = useNavigate();
  const form = usePaperoAutosaveForm(environmentId, papero);
  const threadRef = scopeThreadRef(environmentId, papero.threadId);
  const thread = useThreadShell(threadRef);
  const setModelSelection = useOrchestrationCommand(threadEnvironment.setModelSelection, {
    label: "change model",
  });
  const setRuntimeMode = useOrchestrationCommand(threadEnvironment.setRuntimeMode, {
    label: "change permissions",
  });
  return (
    <PaperoPageFrame
      title={papero.name}
      onBack={onBack}
      action={
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            void navigate({ to: "/notes", search: { view: "search", papero: papero.id } })
          }
        >
          {gt("Memory in Notes")}
        </Button>
      }
    >
      <PaperoAppearanceSection
        name={form.name}
        onNameChange={form.setName}
        onNameBlur={form.saveNow}
        duck={form.duck}
        onDuckChange={form.setDuck}
      />
      <InstructionsSection
        value={form.instructions}
        onChange={form.setInstructions}
        onBlur={form.saveNow}
      />
      <PaperoModelSection
        environmentId={environmentId}
        selection={thread?.modelSelection ?? null}
        onSelectionChange={(modelSelection) =>
          void setModelSelection({
            environmentId,
            input: { threadId: papero.threadId, modelSelection },
          })
        }
        runtimeMode={thread?.runtimeMode ?? DEFAULT_RUNTIME_MODE}
        onRuntimeModeChange={(runtimeMode) =>
          void setRuntimeMode({
            environmentId,
            input: { threadId: papero.threadId, runtimeMode, createdAt: new Date().toISOString() },
          })
        }
        disabled={thread === null}
      />
      <PaperoProjectSection environmentId={environmentId} value={papero.projectId} />
      <PaperoMemorySection environmentId={environmentId} papero={papero} />
      <PaperoRemoveSection
        environmentId={environmentId}
        papero={papero}
        beforeRemove={form.stop}
        onRemoveFailed={form.resume}
      />
    </PaperoPageFrame>
  );
}

/** Name, instructions and duck of a saved Papero, saved as they change. */
function usePaperoAutosaveForm(environmentId: EnvironmentId, papero: Papero) {
  const update = useAtomCommand(quackEnvironment.updatePapero);
  const [name, setName] = useState(papero.name);
  // A rename made elsewhere, such as in the sidebar, shows here unless the field holds typing
  // not saved yet. Left stale, the next save of another field would undo it.
  const [savedName, setSavedName] = useState(papero.name);
  if (papero.name !== savedName) {
    setSavedName(papero.name);
    if (name === savedName) setName(papero.name);
  }
  const [instructions, setInstructions] = useState(papero.instructions);
  const [duck, setDuck] = useState(() => paperoDuckId(papero));
  const draft = name.trim() === "" ? null : { name: name.trim(), instructions, duck };
  const autosave = useAutosave(draft, async (input) => {
    const result = await update({ environmentId, input: { id: papero.id, ...input } });
    if (result._tag !== "Success") throw new Error("Papero not saved");
  });
  const textKey = JSON.stringify([name, instructions]);
  // Text saves after a pause in typing or when the field loses focus; a pick saves at once.
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- schedules the timer-driven save when the text changes
  useEffect(() => {
    autosave.schedule(800);
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- The key is the change that schedules a save.
  }, [autosave, textKey]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- saves a duck pick at once
  useEffect(() => {
    autosave.schedule(0);
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- The key is the change that schedules a save.
  }, [autosave, duck]);
  return {
    name,
    setName,
    instructions,
    setInstructions,
    duck,
    setDuck,
    saveNow: () => autosave.schedule(0),
    // A save that lands after removal would recreate the Papero.
    stop: autosave.stop,
    resume: autosave.resume,
  };
}
