import { createQuackEnvironmentAtoms } from "@t3tools/client-runtime/state/quack";
import type { EnvironmentId } from "@t3tools/contracts";
import { useMessages } from "gt-react";

import { connectionAtomRuntime } from "../connection/runtime";
import { usePrimaryEnvironmentId } from "../state/environments";
import { useEnvironmentQuery } from "../state/query";
import { paperoThreadKey } from "./paperoThreads";

export const quackEnvironment = createQuackEnvironmentAtoms(connectionAtomRuntime);

/** Paperi, tasks and the calendar live on the primary environment, like the person's duck. */
export function useQuackEnvironmentId(): EnvironmentId | null {
  return usePrimaryEnvironmentId();
}

export function usePaperi(environmentId: EnvironmentId | null) {
  const query = useEnvironmentQuery(
    environmentId === null ? null : quackEnvironment.paperi({ environmentId, input: {} }),
    useMessages(),
  );
  return { paperi: query.data?.paperi ?? null, error: query.error };
}

export function useQuackTasks(environmentId: EnvironmentId | null, archived = false) {
  const query = useEnvironmentQuery(
    environmentId === null ? null : quackEnvironment.tasks({ environmentId, input: { archived } }),
    useMessages(),
  );
  return { tasks: query.data?.tasks ?? null, error: query.error };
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
