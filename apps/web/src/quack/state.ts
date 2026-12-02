import {
  createQuackEnvironmentAtoms,
  resolveQuackEnvironmentId,
} from "@t3tools/client-runtime/state/quack";
import type { EnvironmentId } from "@t3tools/contracts";
import { useMessages } from "gt-react";

import { connectionAtomRuntime } from "../connection/runtime";
import { useClientSettings } from "../hooks/useSettings";
import { useEnvironments, usePrimaryEnvironmentId } from "../state/environments";
import { useEnvironmentQuery } from "../state/query";
import { paperoThreadKey } from "./paperoThreads";

export const quackEnvironment = createQuackEnvironmentAtoms(connectionAtomRuntime);

/**
 * Paperi, tasks, the calendar and notes live on one environment: the one chosen in Settings, else
 * the primary, like the person's duck.
 */
export function useQuackEnvironmentId(): EnvironmentId | null {
  const chosen = useClientSettings((settings) => settings.quackEnvironmentId);
  const primary = usePrimaryEnvironmentId();
  const { environments } = useEnvironments();
  return resolveQuackEnvironmentId(
    chosen,
    environments.map((environment) => environment.environmentId),
    primary,
  );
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
