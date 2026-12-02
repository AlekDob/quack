// Adapted from Up.computer (MIT), packages/tasks-web/src/planner/ui/plannerContext.ts
import { createContext, use } from "react";

import type { PlannerActions } from "../data/plannerData.ts";
import type { PlannerKind, PlannerPreferences } from "../data/preferences.ts";
import type { WindowStore } from "../windows/windowStore.ts";
import type { PlannerProject } from "./ProjectChip.tsx";

/**
 * What every planner component reads and that changes rarely: the writes,
 * the environment's projects and the preferences. Data that changes with
 * every write travels as props.
 */
export interface PlannerContextValue {
  readonly environmentId: string;
  /** The planner's writes, under the old store's method names. */
  readonly store: PlannerActions;
  readonly windows: WindowStore;
  readonly projects: readonly PlannerProject[];
  readonly projectById: ReadonlyMap<string, PlannerProject>;
  readonly preferences: PlannerPreferences;
  /** Whether the list shows tasks or routines. */
  readonly kind: PlannerKind;
  /** Today, YYYY-MM-DD, kept current by the view. */
  readonly today: string;
}

export const PlannerContext = createContext<PlannerContextValue | null>(null);

export function usePlanner(): PlannerContextValue {
  const value = use(PlannerContext);
  if (!value) throw new Error("usePlanner must be used inside the planner.");
  return value;
}
