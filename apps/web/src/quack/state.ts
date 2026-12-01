import { createQuackEnvironmentAtoms } from "@t3tools/client-runtime/state/quack";
import type { EnvironmentId } from "@t3tools/contracts";
import { useMessages } from "gt-react";

import { connectionAtomRuntime } from "../connection/runtime";
import { useServerConfigs } from "../state/entities";
import { usePrimaryEnvironmentId } from "../state/environments";
import { useEnvironmentQuery } from "../state/query";
import { paperoThreadKey } from "./paperoThreads";

export const quackEnvironment = createQuackEnvironmentAtoms(connectionAtomRuntime);

/**
 * Paperi, tasks and the calendar live on one Quack server: this computer's when it runs one,
 * else the first connected server that serves them (a Quack server on a VPS).
 */
export function useQuackEnvironmentId(): EnvironmentId | null {
  const primary = usePrimaryEnvironmentId();
  const configs = useServerConfigs();
  const serves = (id: EnvironmentId) =>
    configs.get(id)?.environment.capabilities.quackPlanner === true;
  if (primary !== null && serves(primary)) return primary;
  return [...configs.keys()].find(serves) ?? null;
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
