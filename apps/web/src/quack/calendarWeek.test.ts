import { describe, expect, it } from "vite-plus/test";

import { addDays, weekDays, weekStart } from "./calendarWeek";

describe("calendarWeek", () => {
  it("starts the week on Monday", () => {
    expect(weekStart("2026-11-30")).toBe("2026-11-30");
    expect(weekStart("2026-12-06")).toBe("2026-11-30");
    expect(weekStart("2026-12-07")).toBe("2026-12-07");
  });

  it("crosses months and years", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
    expect(weekDays("2026-12-28").at(-1)).toBe("2027-01-03");
  });
});
