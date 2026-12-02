import { describe, expect, it } from "vite-plus/test";

import {
  markTaskBlock,
  parseTaskBlock,
  plainBlockText,
  splitTaskMarker,
  taskBlockText,
  withoutTaskMarker,
} from "./quackTaskBlocks.ts";

describe("task blocks", () => {
  it("reads #task, checkbox, title, tags and the marker", () => {
    expect(parseTaskBlock("plain #home")).toBeNull();
    expect(parseTaskBlock("#tasks are not #task-list")).toBeNull();
    expect(parseTaskBlock("[x] Buy milk #Task #home ^t-abc-1")).toEqual({
      tagged: true,
      id: "abc-1",
      done: true,
      title: "Buy milk",
      tags: ["#Task", "#home"],
    });
    expect(parseTaskBlock("[ ] Buy milk ^t-abc")?.tagged).toBe(false);
  });

  it("marks, rewrites, unlinks and hides the marker", () => {
    expect(markTaskBlock("Buy milk #task", "a1")).toBe("[ ] Buy milk #task ^t-a1");
    expect(markTaskBlock("[x] Buy #task ^t-old", "a1")).toBe("[x] Buy #task ^t-a1");
    expect(taskBlockText({ done: true, title: "Bread", tags: ["#task"], id: "a1" })).toBe(
      "[x] Bread #task ^t-a1",
    );
    expect(plainBlockText("[x] Buy milk ^t-a1")).toBe("Buy milk");
    expect(withoutTaskMarker("[ ] Buy #task ^t-a1")).toBe("[ ] Buy #task");
    expect(splitTaskMarker("[ ] Buy #task ^t-a1")).toEqual(["[ ] Buy #task", " ^t-a1"]);
    expect(splitTaskMarker("Buy")).toEqual(["Buy", ""]);
  });
});
