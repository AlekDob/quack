// Adapted from Up.computer (MIT), packages/tasks-web/src/bots/BotPage.tsx (Model, Permissions and Project sections)
import type { EnvironmentId, ProjectId } from "@t3tools/contracts/baseSchemas";
import type { ModelSelection } from "@t3tools/contracts/modelSelection";
import type { RuntimeMode } from "@t3tools/contracts/providerPolicy";
import { createModelSelection, pickModelSelection } from "@t3tools/shared/model";
import { useGT, useMessages } from "gt-react";

import { ProviderModelPicker } from "~/components/chat/ProviderModelPicker";
import { runtimeModeConfig, runtimeModeOptions } from "~/components/chat/runtimeModeConfig";
import { TraitsPicker } from "~/components/chat/TraitsPicker";
import { SettingsRow, SettingsSection } from "~/components/settings/settingsLayout";
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { useEnvironmentSettings } from "~/hooks/useSettings";
import { getCustomModelOptionsByInstance } from "~/modelSelection";
import { providerInstanceEntriesFor } from "~/providerInstances";
import { useProjects } from "~/state/entities";
import { useEnvironmentProviders } from "~/state/environments";
import { EMPTY_SERVER_PROVIDERS } from "~/state/server";

export function PaperoModelSection({
  environmentId,
  selection,
  onSelectionChange,
  runtimeMode,
  onRuntimeModeChange,
  disabled,
}: {
  readonly environmentId: EnvironmentId;
  readonly selection: ModelSelection | null;
  readonly onSelectionChange: (selection: ModelSelection) => void;
  readonly runtimeMode: RuntimeMode;
  readonly onRuntimeModeChange: (mode: RuntimeMode) => void;
  readonly disabled: boolean;
}) {
  const gt = useGT();
  const settings = useEnvironmentSettings(environmentId);
  const providers = useEnvironmentProviders().get(environmentId) ?? EMPTY_SERVER_PROVIDERS;
  const entries = providerInstanceEntriesFor(providers, settings, null);
  const modelOptions = getCustomModelOptionsByInstance(
    settings,
    providers,
    selection?.instanceId,
    selection?.model,
  );
  const activeEntry = entries.find((entry) => entry.instanceId === selection?.instanceId);
  return (
    <SettingsSection title={gt`Model`} hideTitle>
      <SettingsRow
        title={gt`Model`}
        control={
          selection ? (
            <div className="flex min-w-0 flex-wrap items-center justify-end gap-1">
              <ProviderModelPicker
                environmentId={environmentId}
                activeInstanceId={selection.instanceId}
                model={selection.model}
                lockedProvider={null}
                instanceEntries={entries}
                modelOptionsByInstance={modelOptions}
                disabled={disabled}
                onInstanceModelChange={(instanceId, model) =>
                  onSelectionChange(pickModelSelection(selection, instanceId, model))
                }
              />
              {activeEntry ? (
                <TraitsPicker
                  provider={activeEntry.driverKind}
                  models={activeEntry.models}
                  model={selection.model}
                  modelOptions={selection.options ?? []}
                  allowPromptInjectedEffort={false}
                  disabled={disabled}
                  onModelOptionsChange={(options) =>
                    onSelectionChange(
                      createModelSelection(selection.instanceId, selection.model, options),
                    )
                  }
                />
              ) : null}
            </div>
          ) : (
            <span className="text-sm text-muted-foreground">{gt`Configure a provider first`}</span>
          )
        }
      />
      <PermissionsRow value={runtimeMode} onChange={onRuntimeModeChange} disabled={disabled} />
    </SettingsSection>
  );
}

function PermissionsRow({
  value,
  onChange,
  disabled,
}: {
  readonly value: RuntimeMode;
  readonly onChange: (mode: RuntimeMode) => void;
  readonly disabled: boolean;
}) {
  const gt = useGT();
  const m = useMessages();
  const PermissionIcon = runtimeModeConfig[value].icon;
  return (
    <SettingsRow
      title={gt`Permissions`}
      description={gt`What the duck may do in its chat without asking.`}
      control={
        <Select
          value={value}
          disabled={disabled}
          onValueChange={(next) => {
            if (next) onChange(next);
          }}
        >
          <SelectTrigger size="sm" aria-label={gt`Permissions`}>
            <PermissionIcon className="size-3.5 shrink-0 text-muted-foreground" />
            <SelectValue>{m(runtimeModeConfig[value].label)}</SelectValue>
          </SelectTrigger>
          <SelectPopup align="end" alignItemWithTrigger={false}>
            {runtimeModeOptions.map((mode) => {
              const option = runtimeModeConfig[mode];
              const Icon = option.icon;
              return (
                <SelectItem key={mode} value={mode} className="min-w-64">
                  <div className="grid gap-0.5">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <Icon className="size-3.5 shrink-0 text-muted-foreground" />
                      {m(option.label)}
                    </span>
                    <span className="text-xs leading-4 text-muted-foreground">
                      {m(option.description)}
                    </span>
                  </div>
                </SelectItem>
              );
            })}
          </SelectPopup>
        </Select>
      }
    />
  );
}

const NO_PROJECT = "";

/** Where the Papero's chat lives. Fixed after create: the permanent chat cannot move. */
export function PaperoProjectSection({
  environmentId,
  value,
  onChange,
}: {
  readonly environmentId: EnvironmentId;
  readonly value: ProjectId | null;
  /** Omitted for a saved Papero, whose project shows disabled. */
  readonly onChange?: (projectId: ProjectId | null) => void;
}) {
  const gt = useGT();
  const projects = useProjects().filter(
    (project) => project.environmentId === environmentId && !project.isScratch,
  );
  const selected = projects.find((project) => project.id === value);
  return (
    <SettingsSection title={gt`Project`} hideTitle>
      <SettingsRow
        title={gt`Project`}
        description={
          onChange
            ? gt`Where the duck works. It can't change after you create it.`
            : gt`Where the duck works. It's fixed once created.`
        }
        control={
          <Select
            value={selected?.id ?? NO_PROJECT}
            disabled={onChange === undefined}
            onValueChange={(next) => {
              const project = projects.find((candidate) => candidate.id === next);
              onChange?.(project?.id ?? null);
            }}
          >
            <SelectTrigger aria-label={gt`Project`} className="min-w-48">
              <SelectValue>{selected?.title ?? gt`No project`}</SelectValue>
            </SelectTrigger>
            <SelectPopup>
              <SelectItem value={NO_PROJECT}>{gt`No project`}</SelectItem>
              {projects.map((project) => (
                <SelectItem key={project.id} value={project.id}>
                  {project.title}
                </SelectItem>
              ))}
            </SelectPopup>
          </Select>
        }
      />
    </SettingsSection>
  );
}
