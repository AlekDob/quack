import { useAtomValue } from "@effect/atom-react";
import {
  createQuackEnvironmentAtoms,
  resolveQuackEnvironmentId,
} from "@t3tools/client-runtime/state/quack";
import type { EnvironmentId } from "@t3tools/contracts";
import { AsyncResult } from "effect/reactivity";

import { connectionAtomRuntime } from "../connection/runtime";
import { useEnvironments } from "./environments";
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

export function usePaperi(environmentId: EnvironmentId | null) {
  const query = useEnvironmentQuery(
    environmentId === null ? null : quackEnvironment.paperi({ environmentId, input: {} }),
  );
  return { paperi: query.data?.paperi ?? null, error: query.error };
}
