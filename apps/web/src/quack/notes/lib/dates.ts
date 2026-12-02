// Daily pages live at Daily/YYYY-MM-DD.md, the path the server and the agents use too.
function todayId(date = new Date()): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export const dailyPath = (date = new Date()) => `Daily/${todayId(date)}.md`;

/** Like a Logseq day: just one empty first block, no fixed sections. */
export const dailyTemplate = (date = new Date()) => `# ${todayId(date)}\n\n- \n`;

const DAILY_RE = /^Daily\/(\d{4})-(\d{2})-(\d{2})\.md$/;

/** The day a daily note is for, or null for any other note. */
function journalDate(path: string): Date | null {
  const match = DAILY_RE.exec(path);
  if (!match) return null;
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

/** "18 Oct 2026" in the UI language, as Logseq titles its days. */
export const journalTitle = (path: string, locale: string): string | null =>
  journalDate(path)?.toLocaleDateString(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
  }) ?? null;

/** "2026-12-02" → "2 dic" in the UI language. */
export function shortDay(day: string, locale: string): string {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(year ?? 0, (month ?? 1) - 1, date ?? 1).toLocaleDateString(locale, {
    day: "numeric",
    month: "short",
  });
}
