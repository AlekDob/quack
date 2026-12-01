import { describe, expect, it } from "vite-plus/test";

import { foldNotesIndex } from "./quack.ts";

const meta = (path: string, updatedAt = 0) =>
  ({ path, updatedAt, type: null, topics: [], agents: "tutti" }) as const;

describe("foldNotesIndex", () => {
  it("replaces the index on a reset and applies changes after it", () => {
    const first = foldNotesIndex(new Map([["Old.md", meta("Old.md")]]), {
      reset: true,
      notes: [meta("A.md"), meta("B.md")],
      removed: [],
    });
    expect([...first.keys()]).toEqual(["A.md", "B.md"]);
    const next = foldNotesIndex(first, {
      reset: false,
      notes: [meta("C.md"), meta("A.md", 5)],
      removed: ["B.md"],
    });
    expect([...next.values()]).toEqual([meta("A.md", 5), meta("C.md")]);
  });
});
