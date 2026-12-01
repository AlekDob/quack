// Adapted from Alek Notes, src/lib/navMemory.ts
// Memory per history entry: the picked node and the scroll position, so Back returns exactly
// where you were. sessionStorage: it lasts as long as the tab, never in the vault.

const KEY = "quack-notes-nav";

interface Entry {
  readonly picked?: string | undefined;
  readonly scroll?: number | undefined;
}

function read(): Record<string, Entry> {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? "{}") as Record<string, Entry>;
  } catch {
    return {};
  }
}

function write(key: string, patch: Entry) {
  try {
    const all = read();
    all[key] = { ...all[key], ...patch };
    // Keep the newest 200 history entries: plenty for one tab, never unbounded.
    for (const old of Object.keys(all).slice(0, -200)) delete all[old];
    sessionStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // Private mode or quota: navigation still works, only without memory.
  }
}

export const rememberSelection = (key: string, picked: string) => write(key, { picked });
export const rememberScroll = (key: string, scroll: number) => write(key, { scroll });
export const recall = (key: string): Entry => read()[key] ?? {};
