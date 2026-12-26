import {
  createQuackEnvironmentAtoms,
  isQuackServerUnreachable,
  resolveQuackEnvironmentId,
} from "@t3tools/client-runtime/state/quack";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { useMessages } from "gt-react";

import { connectionAtomRuntime } from "../connection/runtime";
import { useClientSettings, useClientSettingsHydrated } from "../hooks/useSettings";
import { useEnvironments, usePrimaryEnvironmentId } from "../state/environments";
import { useEnvironmentPresentation } from "../state/presentation";
import { useEnvironmentQuery } from "../state/query";
import { paperoThreadKey } from "@t3tools/shared/paperoThreads";

export const quackEnvironment = createQuackEnvironmentAtoms(connectionAtomRuntime);

/**
 * Paperi, tasks, the calendar and notes live on one environment: the one chosen in Settings, else
 * the primary, like the person's duck.
 */
export function useQuackEnvironmentId(): EnvironmentId | null {
  const chosen = useClientSettings((settings) => settings.quackEnvironmentId);
  const settingsHydrated = useClientSettingsHydrated();
  const primary = usePrimaryEnvironmentId();
  const { environments, isReady } = useEnvironments();
  return resolveQuackEnvironmentId(
    chosen,
    environments.map((environment) => environment.environmentId),
    primary,
    settingsHydrated && isReady,
  );
}

/** The chosen Quack server when it is linked but unreachable, with its name and last error. */
export function useUnreachableQuackServer() {
  const environmentId = useQuackEnvironmentId();
  const { presentation } = useEnvironmentPresentation(environmentId);
  if (environmentId === null || !presentation) return null;
  if (!isQuackServerUnreachable(presentation.connection)) return null;
  return { label: presentation.entry.target.label, error: presentation.connection.error };
}

export function usePaperi(environmentId: EnvironmentId | null) {
  const query = useEnvironmentQuery(
    environmentId === null ? null : quackEnvironment.paperi({ environmentId, input: {} }),
    useMessages(),
  );
  return { paperi: query.data?.paperi ?? null, error: query.error };
}

/** The permanent chats of the person's Paperi, as environment:thread keys. */
export function usePaperoThreadKeys(): ReadonlySet<string> {
  const environmentId = useQuackEnvironmentId();
  const { paperi } = usePaperi(environmentId);
  return new Set(
    environmentId === null
      ? []
      : (paperi ?? []).map((papero) => paperoThreadKey(environmentId, papero.threadId)),
  );
}
