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
 * Paperi, tasks, the calendar and Notes live on one Quack server, shared by every device:
 * a connected remote one (the VPS) first, else this computer's.
 */
export function useQuackEnvironmentId(): EnvironmentId | null {
  const primary = usePrimaryEnvironmentId();
  const configs = useServerConfigs();
  const serving = [...configs.keys()].filter(
    (id) => configs.get(id)?.environment.capabilities.quackPlanner === true,
  );
  return serving.find((id) => id !== primary) ?? serving[0] ?? null;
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
