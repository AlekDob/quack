import { describe, expect, it } from "vite-plus/test";

import { rebaseBody, shiftCaret } from "./rebase.ts";

describe("rebaseBody", () => {
  it("takes the server's rewritten line while keeping local edits elsewhere", () => {
    const base = "- a\n- Buy #task\n- b";
    const server = "- a\n- [ ] Buy #task ^t-1\n- b";
    expect(rebaseBody(base, server, "- a\n- Buy #task\n- b and more")).toBe(
      "- a\n- [ ] Buy #task ^t-1\n- b and more",
    );
    expect(rebaseBody(base, server, base)).toBe(server);
  });

  it("inserts a line the planner appended after the same line", () => {
    const base = "# Day\n\n- a\n";
    const server = "# Day\n\n- a\n- [ ] Pay #task ^t-2\n";
    expect(rebaseBody(base, server, "# Day\n\n- a\n- typing\n")).toBe(
      "# Day\n\n- a\n- [ ] Pay #task ^t-2\n- typing\n",
    );
  });

  it("keeps the caret on the same text", () => {
    expect(shiftCaret("Buy #task", "[ ] Buy #task ^t-1", 3)).toBe(7);
    expect(shiftCaret("abc", "xyz", 5)).toBe(3);
  });
});
