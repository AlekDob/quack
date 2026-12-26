import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { resolveProjectSettings } from "@t3tools/shared/projectSettings";

import { useEnvironmentSettings } from "~/hooks/useSettings";
import { resolveProjectDefaultProviderModelSelection } from "~/providerInstances";
import { useEnvironmentProviders } from "~/state/environments";

/** A new Papero starts with the model and mode a new chat without a project would get. */
export function usePaperoDefaults(environmentId: EnvironmentId) {
  const settings = useEnvironmentSettings(environmentId);
  const providers = useEnvironmentProviders().get(environmentId) ?? [];
  const resolved = resolveProjectSettings(settings, null).settings;
  return {
    modelSelection:
      resolved.defaultModelSelection ??
      resolveProjectDefaultProviderModelSelection(providers, settings, null),
    runtimeMode: resolved.defaultRuntimeMode,
  };
}
