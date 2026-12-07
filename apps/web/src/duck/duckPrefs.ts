import * as Schema from "effect/Schema";

import {
  getLocalStorageItem,
  useLocalStorage,
  writeLocalStorageValue,
} from "~/hooks/useLocalStorage";

const DUCK_IMAGES = import.meta.glob<string>("./ducks/*.webp", { eager: true, import: "default" });

const duckIdOf = (path: string) => path.slice(path.lastIndexOf("/") + 1, -".webp".length);

/** Every duck avatar id (`duck1`…`duck35`, `jack`, `astro`), in picker order. */
export const DUCK_IDS = Object.keys(DUCK_IMAGES)
  .map(duckIdOf)
  .sort((a, b) => a.localeCompare(b, "en", { numeric: true }));

const DEFAULT_DUCK = "duck1";

/** An id no longer shipped falls back to the default duck instead of a broken image. */
export function duckImageUrl(duck: string): string {
  return DUCK_IMAGES[`./ducks/${duck}.webp`] ?? DUCK_IMAGES[`./ducks/${DEFAULT_DUCK}.webp`] ?? "";
}

const DuckPrefsSchema = Schema.Struct({
  name: Schema.String,
  duck: Schema.String,
  // Prefs saved before onboarding existed have no field: those people already met the duck.
  onboarded: Schema.optional(Schema.Boolean),
  // Onboarding's "two lines about you", kept here until a sync appends them to USER.md.
  pendingAbout: Schema.optional(Schema.String),
});
export type DuckPrefs = typeof DuckPrefsSchema.Type;

const DEFAULT_NAME = "Papero";
const DEFAULT_PREFS: DuckPrefs = { name: DEFAULT_NAME, duck: DEFAULT_DUCK, onboarded: false };

/** Per device, like the theme: the duck's look is a personal taste, not account data. */
const PREFS_KEY = "quack:papero";

export function useDuckPrefs() {
  return useLocalStorage(PREFS_KEY, DEFAULT_PREFS, DuckPrefsSchema);
}

/** For code outside React (brain sync); hooks reading the prefs re-render on writes. */
export function readDuckPrefs(): DuckPrefs {
  try {
    return getLocalStorageItem(PREFS_KEY, DuckPrefsSchema) ?? DEFAULT_PREFS;
  } catch {
    return DEFAULT_PREFS;
  }
}

export function updateDuckPrefs(update: (prefs: DuckPrefs) => DuckPrefs): void {
  writeLocalStorageValue(PREFS_KEY, update, DEFAULT_PREFS, DuckPrefsSchema);
}

/** Clears the queued text only if it is still the one that was appended. */
export function withoutPendingAbout(prefs: DuckPrefs, appended: string): DuckPrefs {
  if (prefs.pendingAbout !== appended) return prefs;
  const { pendingAbout: _appended, ...rest } = prefs;
  return rest;
}

export function duckDisplayName(prefs: DuckPrefs): string {
  return prefs.name.trim() || DEFAULT_NAME;
}

export function isDuckOnboarded(prefs: DuckPrefs): boolean {
  return prefs.onboarded !== false;
}
