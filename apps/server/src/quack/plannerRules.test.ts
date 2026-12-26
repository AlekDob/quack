import {
  QuackScheduleEntryId,
  QuackTaskId,
  type QuackScheduleEntry,
} from "@t3tools/contracts/quack/planner";
import { describe, expect, it } from "@effect/vitest";

import {
  centeredRanks,
  daysInRange,
  followTaskState,
  placementNeighbours,
  ranksBetween,
} from "./plannerRules.ts";

const entry = (
  id: string,
  position: string,
  overrides: Partial<QuackScheduleEntry> = {},
): QuackScheduleEntry => ({
  id: QuackScheduleEntryId.make(id),
  taskId: QuackTaskId.make("task"),
  date: "2026-12-01",
  position,
  startTime: null,
  durationMinutes: null,
  status: "open",
  createdAt: "2026-11-30T08:00:00.000Z",
  updatedAt: "2026-11-30T08:00:00.000Z",
  ...overrides,
});

describe("ranksBetween", () => {
  it("returns increasing ranks strictly inside the gap", () => {
    const ranks = ranksBetween("0000000100000000", "0000000200000000", 3)!;
    expect(ranks).toHaveLength(3);
    expect([...ranks].sort()).toEqual(ranks);
    expect(ranks[0]! > "0000000100000000" && ranks[2]! < "0000000200000000").toBe(true);
  });

  it("returns null when the gap is used up, and a rebalance makes room", () => {
    expect(ranksBetween("0000000000000001", "0000000000000002", 1)).toBeNull();
    const [low, high] = centeredRanks(2);
    expect(ranksBetween(low!, high!, 1)).toHaveLength(1);
  });
});

describe("placementNeighbours", () => {
  const day = [
    entry("a", "0000000100000000", { startTime: "09:00" }),
    entry("b", "0000000200000000", { startTime: "14:00" }),
    entry("c", "0000000300000000"),
  ];

  it("puts a timed entry before the first one that starts later", () => {
    expect(placementNeighbours(day, undefined, "10:00")).toEqual({
      lower: "0000000100000000",
      upper: "0000000200000000",
    });
  });

  it("puts an untimed entry last and honours explicit placements", () => {
    expect(placementNeighbours(day, undefined, null)).toEqual({
      lower: "0000000300000000",
      upper: null,
    });
    expect(placementNeighbours(day, { at: "top" }, null)).toEqual({
      lower: null,
      upper: "0000000100000000",
    });
    expect(placementNeighbours(day, { after: QuackScheduleEntryId.make("b") }, null)).toEqual({
      lower: "0000000200000000",
      upper: "0000000300000000",
    });
    expect(placementNeighbours(day, { before: QuackScheduleEntryId.make("x") }, null)).toBe(
      "Entry x is not on that date.",
    );
  });
});

describe("followTaskState", () => {
  const open = { status: "To Do" as const, kind: "task" as const, archived: false };
  const done = { ...open, status: "Done" as const };
  const at = "2026-12-01T10:00:00.000Z";

  it("completes entries up to today and removes later ones when the task is done", () => {
    const past = entry("past", "0000000100000000", { date: "2026-11-30" });
    const later = entry("later", "0000000100000000", { date: "2026-12-05" });
    const result = followTaskState({
      entries: [past, later],
      from: open,
      to: done,
      today: "2026-12-01",
      at,
      doneAt: null,
    });
    expect(result.updated.map((e) => [e.id, e.status])).toEqual([["past", "done"]]);
    expect(result.removed.map((e) => e.id)).toEqual(["later"]);
  });

  it("reopens only today's entry that became done with the task", () => {
    const doneAt = "2026-12-01T09:00:00.000Z";
    const today = entry("today", "0000000100000000", { status: "done", updatedAt: doneAt });
    const result = followTaskState({
      entries: [today],
      from: done,
      to: open,
      today: "2026-12-01",
      at,
      doneAt,
    });
    expect(result.updated.map((e) => e.status)).toEqual(["open"]);
  });

  it("leaves a routine's entries alone", () => {
    const routine = { ...open, kind: "routine" as const };
    const result = followTaskState({
      entries: [entry("x", "0000000100000000")],
      from: routine,
      to: { ...routine, status: "Done" },
      today: "2026-12-01",
      at,
      doneAt: null,
    });
    expect(result).toEqual({ updated: [], removed: [] });
  });

  it("skips open entries when the task is archived", () => {
    const result = followTaskState({
      entries: [entry("x", "0000000100000000")],
      from: open,
      to: { ...open, archived: true },
      today: "2026-12-01",
      at,
      doneAt: null,
    });
    expect(result.updated.map((e) => e.status)).toEqual(["skipped"]);
  });
});

it("counts the days of a range, both ends included", () => {
  expect(daysInRange("2026-12-01", "2026-12-07")).toBe(7);
  expect(daysInRange("2026-12-07", "2026-12-01")).toBeLessThan(1);
});
