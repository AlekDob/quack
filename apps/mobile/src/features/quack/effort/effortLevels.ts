import {
  getDescriptorStringValue,
  getPromptControlledTraits,
  getTraitSelectChange,
  isReasoningSelect,
  selectableProviderOptionChoices,
} from "@t3tools/client-runtime/model-traits";
import type { ModelCapabilities } from "@t3tools/contracts/model";
import type { ModelSelection } from "@t3tools/contracts/modelSelection";

import { resolveProviderOptionDescriptors } from "../../../lib/providerOptions";

/** Finger travel per level. Small because the model pill sits near the right screen edge. */
export const EFFORT_STEP_PX = 20;

/** The model's pickable effort levels, lowest first; null when there is nothing to slide through. */
export function resolveEffortLevels(input: {
  readonly capabilities: ModelCapabilities | null | undefined;
  readonly selection: ModelSelection;
  readonly reportedSelection: ModelSelection | null | undefined;
  readonly prompt: string;
}) {
  const descriptors = resolveProviderOptionDescriptors({
    capabilities: input.capabilities,
    selections: input.selection.options,
  });
  const descriptor = descriptors.find(isReasoningSelect);
  if (!descriptor) return null;
  const traits = { ...getPromptControlledTraits(descriptors, input.prompt), descriptors };
  const choices = selectableProviderOptionChoices(descriptor);
  // A typed "Ultrathink" owns the effort until the person edits the prompt.
  if (choices.length < 2 || traits.ultrathinkPromptControlled) return null;
  const index = [
    getDescriptorStringValue(descriptor, input.selection, input.reportedSelection),
    getDescriptorStringValue(descriptor),
  ]
    .map((value) => choices.findIndex((choice) => choice.id === value))
    .find((position) => position >= 0);
  return {
    label: descriptor.label,
    choices,
    index: index ?? 0,
    optionsFor: (id: string) =>
      getTraitSelectChange(traits, descriptor, input.prompt, id)?.modelOptions ?? null,
  };
}

export type EffortLevels = NonNullable<ReturnType<typeof resolveEffortLevels>>;

/** Right raises the effort, left lowers it. The first step needs a full travel, so a still hold changes nothing. */
export function effortIndexAt(start: number, translationX: number, count: number): number {
  return Math.min(count - 1, Math.max(0, start + Math.trunc(translationX / EFFORT_STEP_PX)));
}
