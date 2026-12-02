import { describe, expect, it } from "vite-plus/test";

import { paperoThreadKey, withoutPaperoThreads } from "./paperoThreads.ts";

describe("withoutPaperoThreads", () => {
  const threads = [
    { environmentId: "local", id: "a" },
    { environmentId: "local", id: "papero" },
    { environmentId: "vps", id: "papero" },
  ];

  it("hides only the Papero's chat on its own environment", () => {
    const hidden = new Set([paperoThreadKey("local", "papero")]);
    expect(withoutPaperoThreads(threads, hidden).map((t) => `${t.environmentId}/${t.id}`)).toEqual([
      "local/a",
      "vps/papero",
    ]);
  });

  it("returns the same array when no Papero exists", () => {
    expect(withoutPaperoThreads(threads, new Set())).toBe(threads);
  });
});
