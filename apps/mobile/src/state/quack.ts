import { useAtomValue } from "@effect/atom-react";
import {
  createQuackEnvironmentAtoms,
  isQuackServerUnreachable,
  resolveQuackEnvironmentId,
} from "@t3tools/client-runtime/state/quack";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { paperoThreadKey } from "@t3tools/shared/paperoThreads";
import { AsyncResult } from "effect/reactivity";

import { connectionAtomRuntime } from "../connection/runtime";
import { useEnvironments } from "./environments";
import { environmentPresentations } from "./presentation";
import { mobilePreferencesAtom } from "./preferences";
import { useEnvironmentQuery } from "./query";

export const quackEnvironment = createQuackEnvironmentAtoms(connectionAtomRuntime);

/**
 * Paperi, tasks, the calendar and notes live on one environment: the one chosen in Settings, else
 * the first one the phone knows (web's primary is the server that serves it; the phone has none).
 */
export function useQuackEnvironmentId(): EnvironmentId | null {
  const preferences = useAtomValue(mobilePreferencesAtom);
  const chosen = AsyncResult.isSuccess(preferences) ? preferences.value.quackEnvironmentId : null;
  const { environments, isReady } = useEnvironments();
  const ids = environments.map((environment) => environment.environmentId);
  return resolveQuackEnvironmentId(
    chosen,
    ids,
    ids[0] ?? null,
    AsyncResult.isSuccess(preferences) && isReady,
  );
}

/** The chosen Quack server when it is linked but cannot connect, so screens stop waiting on it. */
export function useUnreachableQuackServer(environmentId: EnvironmentId | null) {
  const presentations = useAtomValue(environmentPresentations.presentationsAtom);
  const presentation = environmentId === null ? undefined : presentations.get(environmentId);
  if (!presentation || !isQuackServerUnreachable(presentation.connection)) return null;
  return { label: presentation.entry.target.label, error: presentation.connection.error };
}

export function usePaperi(environmentId: EnvironmentId | null) {
  const query = useEnvironmentQuery(
    environmentId === null ? null : quackEnvironment.paperi({ environmentId, input: {} }),
  );
  return { paperi: query.data?.paperi ?? null, error: query.error };
}

/** The permanent chats of the person's agents, as environment:thread keys. */
export function usePaperoThreadKeys(): ReadonlySet<string> {
  const environmentId = useQuackEnvironmentId();
  const { paperi } = usePaperi(environmentId);
  return new Set(
    environmentId === null
      ? []
      : (paperi ?? []).map((papero) => paperoThreadKey(environmentId, papero.threadId)),
  );
}
