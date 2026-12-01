// Adapted from Alek Notes, src/lib/__tests__/spatial.test.ts
import { describe, expect, it } from "vite-plus/test";

import { insertChild, parseBlocks, serializeBlocks, shiftBlock } from "./blocks.ts";
import { blockCrumbs, folderCrumbs, noteCrumbs } from "./crumbs.ts";
import {
  addressMap,
  blockAddress,
  blockAncestors,
  blockLabel,
  citingAddress,
  folderChain,
  indexOfAddress,
  noteBlocks,
} from "./spatial.ts";

describe("spatial addresses", () => {
  const blocks = parseBlocks("# T\n\n- a\n  - a1\n  - a2\n    - a2x\n- b\n\ntesto\n- c");
  const idx = (t: string) => blocks.findIndex((b) => b.kind === "item" && b.text === t);

  it("addresses items by sibling path and resolves them back", () => {
    const expected: Record<string, string> = {
      a: "0",
      a1: "0.0",
      a2: "0.1",
      a2x: "0.1.0",
      b: "1",
      c: "2",
    };
    for (const [text, addr] of Object.entries(expected)) {
      expect(blockAddress(blocks, idx(text)), text).toBe(addr);
      expect(indexOfAddress(blocks, addr), addr).toBe(idx(text));
    }
  });

  it("computes all addresses in one pass, identical to blockAddress", () => {
    const map = addressMap(blocks);
    blocks.forEach((b, i) =>
      expect(map[i]).toBe(b.kind === "item" ? blockAddress(blocks, i) : null),
    );
  });

  it("keeps zoomed edits inside the zoomed block", () => {
    expect(shiftBlock(blocks, idx("a1"), -1, 1)).toBe(blocks);
    expect(serializeBlocks(insertChild(blocks, idx("a")).blocks)).toContain("    - a2x\n  - \n- b");
    expect(serializeBlocks(insertChild(blocks, idx("a"), true).blocks)).toContain(
      "- a\n  - \n  - a1",
    );
  });

  it("rejects addresses that do not exist", () => {
    for (const bad of ["", "9", "0.5", "0.1.0.0", "x", "-1"])
      expect(indexOfAddress(blocks, bad), bad).toBe(-1);
  });

  it("lists real ancestors only", () => {
    expect(blockAncestors(blocks, idx("a2x")).map((i) => blocks[i]!.text)).toEqual(["a", "a2"]);
    expect(blockAncestors(blocks, idx("c"))).toEqual([]);
  });

  it("makes short readable labels and folder chains", () => {
    expect(blockLabel("[ ] vedi [[Kasun|K]] e **bold**")).toBe("vedi K e bold");
    expect(blockLabel("x".repeat(60))).toHaveLength(39);
    expect(folderChain("Archivio/2026/Kasun.md")).toEqual(["Archivio", "Archivio/2026"]);
    expect(folderChain("Inizio.md")).toEqual([]);
  });
});

describe("crumbs", () => {
  it("follows the real folder hierarchy and highlights the step taken", () => {
    expect(folderCrumbs("")).toEqual([]);
    expect(folderCrumbs("A/B")).toEqual([
      { label: null, to: { view: "folder", dir: "" }, childId: "dir:A" },
      { label: "A", to: { view: "folder", dir: "A" }, childId: "dir:A/B" },
    ]);
    expect(noteCrumbs("A/B/x.md").map((c) => [c.label, c.childId])).toEqual([
      [null, "dir:A"],
      ["A", "dir:A/B"],
      ["B", "note:A/B/x.md"],
    ]);
    expect(noteCrumbs("Inizio.md")).toEqual([
      { label: null, to: { view: "folder", dir: "" }, childId: "note:Inizio.md" },
    ]);
  });

  it("adds the note and ancestor blocks when zoomed, never linked notes", () => {
    const blocks = noteBlocks("---\ntags:\n  - x\n---\n- a [[Altra]]\n  - b\n    - c");
    const crumbs = blockCrumbs("A/x.md", "X", blocks, indexOfAddress(blocks, "0.0.0"));
    expect(crumbs.map((c) => [c.label, c.to, c.childId])).toEqual([
      [null, { view: "folder", dir: "" }, "dir:A"],
      ["A", { view: "folder", dir: "A" }, "note:A/x.md"],
      ["X", { view: "note", path: "A/x.md" }, "blk:0"],
      ["a Altra", { view: "note", path: "A/x.md", b: "0" }, "blk:0.0"],
      ["b", { view: "note", path: "A/x.md", b: "0.0" }, "blk:0.0.0"],
    ]);
  });
});

describe("backlink arrival", () => {
  it("finds the citing block, ignoring frontmatter", () => {
    expect(citingAddress('---\nfonte: "[[K]]"\n---\n- x\n  - da [[k]]', "K")).toBe("0.0");
    expect(citingAddress('---\nfonte: "[[K]]"\n---\n- x', "K")).toBeNull();
  });
});
