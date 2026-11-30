// Calendario: date helpers on YYYY-MM-DD strings, in the viewer's time zone.

const pad = (value: number) => String(value).padStart(2, "0");

export function toIsoDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function fromIsoDate(iso: string): Date {
  const [year, month, day] = iso.split("-").map(Number) as [number, number, number];
  return new Date(year, month - 1, day);
}

export function addDays(iso: string, days: number): string {
  const date = fromIsoDate(iso);
  date.setDate(date.getDate() + days);
  return toIsoDate(date);
}

/** The Monday of the week that holds `iso`: Italian weeks start on Monday. */
export function weekStart(iso: string): string {
  return addDays(iso, -((fromIsoDate(iso).getDay() + 6) % 7));
}

export function weekDays(start: string): ReadonlyArray<string> {
  return Array.from({ length: 7 }, (_, index) => addDays(start, index));
}

export function isoDateToLocalDate(iso: string): Date {
  return fromIsoDate(iso);
}
