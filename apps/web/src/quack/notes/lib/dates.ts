// Adapted from Alek Notes, src/lib/dates.ts
import { dailyNoteDay } from "@t3tools/shared/quackNotes";

/** A day like Logseq: only a first empty block, no fixed sections. */
export const dailyTemplate = (day: string) => `# ${day}\n\n- \n`;

/** "2026-12-02" → "2 dic" (in `locale`). */
export function shortDay(day: string, locale: string): string {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(year!, month! - 1, date).toLocaleDateString(locale, {
    day: "numeric",
    month: "short",
  });
}

/** Title of a daily note, Logseq-style: "Daily/2026-10-18.md" → "18 ott 2026"; null for other notes. */
export function journalTitle(path: string, locale: string): string | null {
  const day = dailyNoteDay(path);
  if (day === null) return null;
  const [year, month, date] = day.split("-").map(Number);
  return new Date(year!, month! - 1, date).toLocaleDateString(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
