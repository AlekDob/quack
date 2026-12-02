import { describe, expect, it } from "vite-plus/test";

import { foldNotesIndex, resolveQuackEnvironmentId } from "./quack.ts";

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

describe("resolveQuackEnvironmentId", () => {
  const connected = ["local", "vps"];

  it("uses the fallback when nothing is chosen", () => {
    expect(resolveQuackEnvironmentId(null, connected, "local")).toBe("local");
  });

  it("uses the chosen environment while it is connected", () => {
    expect(resolveQuackEnvironmentId("vps", connected, "local")).toBe("vps");
  });

  it("falls back when the chosen environment is no longer connected", () => {
    expect(resolveQuackEnvironmentId("gone", connected, "local")).toBe("local");
  });

  it("returns null when nothing is connected", () => {
    expect(resolveQuackEnvironmentId("vps", [], null)).toBeNull();
  });
});

describe("resolveQuackEnvironmentId", () => {
  const connected = ["local", "vps"];

  it("uses the fallback when nothing is chosen", () => {
    expect(resolveQuackEnvironmentId(null, connected, "local")).toBe("local");
  });

  it("uses the chosen environment while it is connected", () => {
    expect(resolveQuackEnvironmentId("vps", connected, "local")).toBe("vps");
  });

  it("falls back when the chosen environment is no longer connected", () => {
    expect(resolveQuackEnvironmentId("gone", connected, "local")).toBe("local");
  });

  it("returns null when nothing is connected", () => {
    expect(resolveQuackEnvironmentId("vps", [], null)).toBeNull();
  });
});
