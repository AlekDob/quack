// Adapted from Alek Notes, src/lib/__tests__/tags.test.ts
import { describe, expect, it } from "vite-plus/test";

import { parseBlocks, removeEmptyBlock, serializeBlocks } from "./blocks.ts";
import { renderInline, wikiHrefToTarget } from "./markdown.ts";
import { applyTag, collectTags, tagOptions, tagQuery } from "./tags.ts";
import { buildVault } from "./vault.ts";

describe("#tag popup", () => {
  it("opens only on a real #tag right before the caret", () => {
    expect(tagQuery("Leggi #boo", 10)).toEqual({ start: 6, query: "boo" });
    expect(tagQuery("#", 1)).toEqual({ start: 0, query: "" });
    expect(tagQuery("https://x.com/#tool", 19)).toBeNull();
    expect(tagQuery("a#b", 3)).toBeNull();
    expect(tagQuery("#boo fine", 9)).toBeNull();
  });

  it("collects tags once, supertags and topics included, colours and code excluded", () => {
    const tags = collectTags(["x #book e #Book `#code` #a1a1aa"], ["design", "book"]);
    expect(tags.filter((tag) => tag.toLowerCase() === "book")).toEqual(["book"]);
    expect(tags).toContain("Human");
    expect(tags).toContain("design");
    expect(tags).not.toContain("code");
    expect(tags).not.toContain("a1a1aa");
  });

  it("ranks prefix matches first and offers a new tag", () => {
    expect(tagOptions(["ebook", "bookmark", "Tool"], "book")).toEqual([
      { tag: "bookmark", isNew: false },
      { tag: "ebook", isNew: false },
      { tag: "book", isNew: true },
    ]);
    expect(tagOptions(["book"], "BOOK").some((option) => option.isNew)).toBe(false);
  });

  it("moves the tag to the end by default, keeps it inline on request", () => {
    const text = "Leggi #boo questo";
    const q = { start: 6, query: "boo" };
    expect(applyTag(text, q, 10, "bookmark", false)).toEqual({
      text: "Leggi questo #bookmark",
      caret: 5,
    });
    expect(applyTag(text, q, 10, "bookmark", true)).toEqual({
      text: "Leggi #bookmark questo",
      caret: 16,
    });
    expect(applyTag("x #Tool #to", { start: 8, query: "to" }, 11, "Tool", false).text).toBe(
      "x #Tool",
    );
  });
});

describe("inline #tags", () => {
  const vault = buildVault(new Map());
  const tagsIn = (text: string) =>
    [...renderInline(text, vault).matchAll(/href="#tag:([^"]+)"/g)].map((match) => match[1]);

  it("renders real tags as links to their search, nothing else", () => {
    expect(tagsIn("#idea and **bold** #Human")).toEqual(["idea", "Human"]);
    expect(tagsIn("`#code` a#b x.com/#y https://x.com/#z #a1a1aa")).toEqual([]);
    expect(wikiHrefToTarget("#tag:idea")).toEqual({ view: "search", q: "#idea" });
  });
});

describe("removeEmptyBlock", () => {
  const ids = (content: string) => parseBlocks(content);

  it("drops an empty item but never the last one, a parent or the zoomed block", () => {
    const blocks = ids("- a\n- \n- b");
    expect(serializeBlocks(removeEmptyBlock(blocks, blocks[1]!.id)!)).toBe("- a\n- b");
    expect(removeEmptyBlock(blocks, blocks[0]!.id)).toBeNull();
    const only = ids("# T\n- ");
    expect(removeEmptyBlock(only, only[1]!.id)).toBeNull();
    const parent = ids("- \n  - child");
    expect(removeEmptyBlock(parent, parent[0]!.id)).toBeNull();
  });

  it("counts only the zoomed block's children", () => {
    const blocks = ids("- root\n  - \n- other");
    expect(removeEmptyBlock(blocks, blocks[1]!.id, { lo: 0, hi: 2, root: 0 })).toBeNull();
    expect(removeEmptyBlock(blocks, blocks[0]!.id, { lo: 0, hi: 2, root: 0 })).toBeNull();
  });
});
