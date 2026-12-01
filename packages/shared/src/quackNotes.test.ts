import { describe, expect, it } from "vite-plus/test";

import {
  appendDailyBlock,
  dailyNoteDay,
  markTaskBlock,
  parseNoteBlocks,
  parseNoteInline,
  parseTaskBlock,
  plainBlockText,
  readNoteReaders,
  romeDayId,
  serializeNoteBlocks,
  shiftNoteBlock,
  taskBlockText,
  withoutTaskMarker,
  writeNoteReaders,
} from "./quackNotes.ts";

describe("note readers", () => {
  it("reads tutti by default, nessuno and Papero lists", () => {
    expect(readNoteReaders("# Hi")).toBe("tutti");
    expect(readNoteReaders("---\nagenti: nessuno\n---\nx")).toBe("nessuno");
    expect(readNoteReaders("---\nagenti:\n  - a1\n  - b2\n---\nx")).toEqual(["a1", "b2"]);
  });

  it("writes agenti in place and drops it for tutti", () => {
    const body = "---\ntipo: Tool\nagenti: [a1]\ntags: [x]\n---\nbody";
    expect(writeNoteReaders(body, "nessuno")).toBe(
      "---\ntipo: Tool\nagenti: nessuno\ntags: [x]\n---\nbody",
    );
    expect(writeNoteReaders(body, "tutti")).toBe("---\ntipo: Tool\ntags: [x]\n---\nbody");
    expect(writeNoteReaders("body", ["a1", "b2"])).toBe("---\nagenti: [a1, b2]\n---\nbody");
    expect(readNoteReaders(writeNoteReaders("body", ["a1", "b2"]))).toEqual(["a1", "b2"]);
  });
});

describe("note blocks", () => {
  const content = "# Title\n- one\n  - child\n- two\n```\n- not an item\n```";

  it("round-trips untouched text", () => {
    expect(serializeNoteBlocks(parseNoteBlocks(content))).toBe(content);
  });

  it("indents an item with its children and refuses impossible moves", () => {
    const blocks = parseNoteBlocks("- a\n- b\n  - c");
    expect(serializeNoteBlocks(shiftNoteBlock(blocks, 1, 1))).toBe("- a\n  - b\n    - c");
    expect(shiftNoteBlock(blocks, 0, 1)).toBe(blocks);
    expect(shiftNoteBlock(blocks, 0, -1)).toBe(blocks);
  });
});

describe("inline tokens", () => {
  it("splits wiki links, aliases and tags", () => {
    expect(parseNoteInline("see [[Mario Rossi|Mario]] #idea, a#b")).toEqual([
      { kind: "text", text: "see " },
      { kind: "link", title: "Mario Rossi", label: "Mario" },
      { kind: "text", text: " " },
      { kind: "tag", tag: "idea" },
      { kind: "text", text: ", a#b" },
    ]);
  });
});

describe("daily", () => {
  it("uses the Rome day and appends after the last bullet", () => {
    // 23:30 UTC on 31 Dec is already 1 Jan in Rome.
    expect(romeDayId(Date.UTC(2026, 11, 31, 23, 30))).toBe("2027-01-01");
    expect(dailyNoteDay("Daily/2026-12-01.md")).toBe("2026-12-01");
    expect(appendDailyBlock(undefined, "2026-12-01", " hi ")).toBe("# 2026-12-01\n\n- hi\n");
    expect(appendDailyBlock("# d\n- a\n-", "d", "b")).toBe("# d\n- a\n- b\n");
  });
});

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
  });
});
