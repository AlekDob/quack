// Adapted from Up.computer (MIT), packages/tasks-web/src/planner/data/preferences.ts
/**
 * Planner preferences and view state, per device in local storage. Every field
 * is optional on disk, so values saved by an older build still decode and
 * missing ones take the defaults.
 */
import * as Schema from "effect/Schema";
import { useEffect, useState } from "react";

import { useLocalStorage } from "~/hooks/useLocalStorage";
import { DAY_COUNT_OPTIONS, todayKey } from "@t3tools/shared/planner/dates";
import { MIN_LIST_WIDTH } from "@t3tools/shared/planner/plannerWidth";

const PlannerPreferencesSchema = Schema.Struct({
  weekViewMode: Schema.optional(Schema.Literals(["queue", "calendar"])),
  /** 0 is Sunday. */
  weekStartDay: Schema.optional(Schema.Int),
  defaultTaskDuration: Schema.optional(Schema.Int),
  defaultRoutineDuration: Schema.optional(Schema.Int),
  cardStyle: Schema.optional(Schema.Literals(["classic", "modern"])),
  showProgress: Schema.optional(Schema.Boolean),
  /** Pixels per quarter hour in the calendar, 5 to 30. */
  slotHeight: Schema.optional(Schema.Int),
});

const PlannerViewStateSchema = Schema.Struct({
  startDate: Schema.optional(Schema.String),
  dayCount: Schema.optional(Schema.Literals(DAY_COUNT_OPTIONS)),
  listWidth: Schema.optional(Schema.Number),
  rightPaneHidden: Schema.optional(Schema.Boolean),
});

export interface PlannerPreferences {
  readonly weekViewMode: "queue" | "calendar";
  readonly weekStartDay: number;
  readonly defaultTaskDuration: number;
  readonly defaultRoutineDuration: number;
  readonly cardStyle: "classic" | "modern";
  readonly showProgress: boolean;
  readonly slotHeight: number;
}

export interface PlannerViewState {
  readonly startDate: string;
  readonly dayCount: (typeof DAY_COUNT_OPTIONS)[number];
  readonly listWidth: number;
  readonly rightPaneHidden: boolean;
}

/** The locale's first day of the week where the browser knows it, else Monday. */
function localeWeekStart(): number {
  try {
    const locale = new Intl.Locale(navigator.language) as Intl.Locale & {
      getWeekInfo?: () => { firstDay: number };
      weekInfo?: { firstDay: number };
    };
    const firstDay = locale.getWeekInfo?.().firstDay ?? locale.weekInfo?.firstDay;
    return firstDay === undefined ? 1 : firstDay % 7;
  } catch {
    return 1;
  }
}

const DEFAULT_LIST_WIDTH = 464;

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

const PLANNER_PREFERENCES_KEY = "quack:planner:preferences";
const PLANNER_VIEW_KEY = "quack:planner:view";
const PLANNER_KIND_KEY = "quack:planner:kind";

export function usePlannerPreferences() {
  const [stored, setStored] = useLocalStorage(
    PLANNER_PREFERENCES_KEY,
    {},
    PlannerPreferencesSchema,
  );
  const preferences: PlannerPreferences = {
    weekViewMode: stored.weekViewMode ?? "queue",
    weekStartDay: clamp(stored.weekStartDay ?? localeWeekStart(), 0, 6),
    defaultTaskDuration: clamp(stored.defaultTaskDuration ?? 30, 1, 1440),
    defaultRoutineDuration: clamp(stored.defaultRoutineDuration ?? 60, 1, 1440),
    cardStyle: stored.cardStyle ?? "modern",
    showProgress: stored.showProgress ?? true,
    slotHeight: clamp(stored.slotHeight ?? 15, 5, 30),
  };
  const update = (patch: Partial<PlannerPreferences>) =>
    setStored((current) => ({ ...current, ...patch }));
  return [preferences, update] as const;
}

export function usePlannerViewState() {
  const today = useTodayKey();
  const [stored, setStored] = useLocalStorage(PLANNER_VIEW_KEY, {}, PlannerViewStateSchema);
  const view: PlannerViewState = {
    startDate:
      stored.startDate && /^\d{4}-\d{2}-\d{2}$/.test(stored.startDate) ? stored.startDate : today,
    dayCount: stored.dayCount ?? 2,
    listWidth: Math.max(MIN_LIST_WIDTH, stored.listWidth ?? DEFAULT_LIST_WIDTH),
    rightPaneHidden: stored.rightPaneHidden ?? false,
  };
  const update = (patch: Partial<PlannerViewState>) =>
    setStored((current) => ({ ...current, ...patch }));
  return [view, update] as const;
}

const PlannerKindSchema = Schema.Literals(["task", "routine"]);
/** Which list the planner shows: Tasks or Routines. */
export type PlannerKind = typeof PlannerKindSchema.Type;

export function useStoredPlannerKind() {
  return useLocalStorage<PlannerKind, PlannerKind>(PLANNER_KIND_KEY, "task", PlannerKindSchema);
}

/** Today's date, read once a minute so the planner follows midnight without reading the clock in render. */
export function useTodayKey(): string {
  const [today, setToday] = useState(() => todayKey());
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- a once-a-minute timer that follows the clock past midnight
  useEffect(() => {
    const timer = setInterval(() => setToday(todayKey()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return today;
}

/** A scroll position kept per device, written at most every 150 ms. */
export function scrollMemory(key: string) {
  const storageKey = `quack:planner:scroll:${key}`;
  return {
    read(): number | null {
      try {
        const value = Number(window.localStorage.getItem(storageKey));
        return Number.isFinite(value) && value > 0 ? value : null;
      } catch {
        return null;
      }
    },
    follow(element: HTMLElement): () => void {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const onScroll = () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          try {
            window.localStorage.setItem(storageKey, String(Math.round(element.scrollTop)));
          } catch {
            // Storage full or blocked: the position is only a convenience.
          }
        }, 150);
      };
      element.addEventListener("scroll", onScroll, { passive: true });
      return () => {
        clearTimeout(timer);
        element.removeEventListener("scroll", onScroll);
      };
    },
  };
}
