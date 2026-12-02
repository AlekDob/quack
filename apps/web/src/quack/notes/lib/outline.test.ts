import { describe, expect, it } from "vite-plus/test";

import {
  hiddenIds,
  joinWithPrevious,
  parseBlocks,
  serializeBlocks,
  shiftBlock,
  splitBlock,
} from "./blocks";
import { blockCrumbs } from "./crumbs";
import { buildEdges, createSim, tickSim } from "./forceLayout";
import { withContent } from "./frontmatter";
import { addressMap, citingAddress, indexOfAddress } from "./spatial";
import { applyTag, tagQuery } from "./tags";

const NOTE = "# Title\n\n- a\n  - a1\n  - a2\n- b\n\n```\n- not a block\n```";

describe("blocks", () => {
  it("round-trips untouched markdown byte for byte", () => {
    expect(serializeBlocks(parseBlocks(NOTE))).toBe(NOTE);
  });

  it("keeps list lines inside code fences raw", () => {
    const items = parseBlocks(NOTE).filter((b) => b.kind === "item");
    expect(items.map((b) => [b.text, b.depth])).toEqual([
      ["a", 0],
      ["a1", 1],
      ["a2", 1],
      ["b", 0],
    ]);
  });

  it("splits, nests and joins like Logseq", () => {
    const blocks = parseBlocks("- hello world\n- next");
    const split = splitBlock(blocks, 0, 5);
    expect(serializeBlocks(split.blocks)).toBe("- hello\n- world\n- next");
    const nested = shiftBlock(split.blocks, 1, 1);
    expect(serializeBlocks(nested)).toBe("- hello\n  - world\n- next");
    const joined = joinWithPrevious(nested, 1);
    expect(joined && serializeBlocks(joined.blocks)).toBe("- helloworld\n- next");
  });

  it("hides the children of a folded block", () => {
    const blocks = parseBlocks("- a\n  - a1\n- b");
    const hidden = hiddenIds(blocks, new Set([blocks[0]?.id ?? ""]));
    expect([...hidden]).toEqual([blocks[1]?.id]);
  });
});

describe("addresses and crumbs", () => {
  const blocks = parseBlocks(NOTE);

  it("maps every item to a sibling-index address and back", () => {
    const addresses = addressMap(blocks);
    expect(addresses.filter(Boolean)).toEqual(["0", "0.0", "0.1", "1"]);
    expect(indexOfAddress(blocks, "0.1")).toBe(addresses.indexOf("0.1"));
    expect(indexOfAddress(blocks, "5")).toBe(-1);
  });

  it("builds folders › note › ancestors for a zoomed block", () => {
    const root = indexOfAddress(blocks, "0.1");
    const crumbs = blockCrumbs({
      path: "Cose/Title.md",
      title: "Title",
      noteType: null,
      blocks,
      root,
      embed: true,
      emptyLabel: "Empty",
    });
    expect(crumbs.map((c) => c.label)).toEqual(["Cose", "Title", "a"]);
    expect(crumbs[2]?.search).toEqual({ path: "Cose/Title.md", b: "0", embed: true });
  });

  it("finds the block that cites a note", () => {
    expect(citingAddress("---\ntags: []\n---\n- x\n  - see [[Mario|him]]", "mario")).toBe("0.0");
  });
});

describe("tags and frontmatter", () => {
  it("moves a picked tag to the end of the node", () => {
    const text = "call #to tomorrow";
    const q = tagQuery(text, 8);
    expect(q).toEqual({ start: 5, query: "to" });
    expect(q && applyTag(text, q, 8, "Tool", false).text).toBe("call tomorrow #Tool");
  });

  it("keeps the frontmatter when the content changes", () => {
    expect(withContent("---\ntags:\n  - a\n---\n- old", "- new")).toBe(
      "---\ntags:\n  - a\n---\n- new",
    );
  });
});

describe("graph", () => {
  it("links notes by [[title]] and settles them apart", () => {
    const notes = [
      { path: "A.md", title: "A" },
      { path: "B.md", title: "B" },
    ];
    const edges = buildEdges(notes, new Map([["A.md", "- see [[b]] and [[Missing]]"]]));
    expect(edges).toEqual([{ from: "A.md", to: "B.md" }]);
    const sim = createSim(["A.md", "B.md"], edges);
    for (let i = 0; i < 50; i++) tickSim(sim, 1);
    const [a, b] = sim.nodes;
    expect(a && b && Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(10);
  });
});
