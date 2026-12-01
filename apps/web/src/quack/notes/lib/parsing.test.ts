// Adapted from Alek Notes, src/lib/__tests__/parsing.test.ts, markdown.test.ts and topics.test.ts
import { describe, expect, it } from "vite-plus/test";

import {
  appendItem,
  hiddenIds,
  joinWithPrevious,
  parseBlocks,
  serializeBlocks,
  shiftBlock,
  splitBlock,
} from "./blocks.ts";
import { linkOnlyTarget, renderInline, renderMarkdown } from "./markdown.ts";
import { makeSnippet, normalize, parseQuery, scoreHit } from "./search.ts";
import { cleanTopic, noteTopics, setTopics } from "./topics.ts";
import { buildVault } from "./vault.ts";

const vaultOf = (...paths: string[]) =>
  buildVault(
    new Map(
      paths.map((path) => [
        path,
        { path, updatedAt: 0, type: null, topics: [], agents: "tutti" as const },
      ]),
    ),
  );

describe("blocks", () => {
  it("round-trips a note byte for byte", () => {
    const body = "---\ntipo: Tool\n---\n# T\n\n- a\n  - [ ] b\n\ntesto\n```\n- code\n```\n- c\n";
    expect(serializeBlocks(parseBlocks(body))).toBe(body);
  });

  it("treats list lines inside code fences as raw text", () => {
    const blocks = parseBlocks("```\n- not a block\n```\n- real");
    expect(blocks.filter((b) => b.kind === "item").map((b) => b.text)).toEqual(["real"]);
  });

  it("nests by indentation and indents a block with its children", () => {
    const blocks = parseBlocks("- a\n- b\n  - c\n- d");
    expect(blocks.map((b) => b.depth)).toEqual([0, 0, 1, 0]);
    const shifted = shiftBlock(blocks, 1, 1);
    expect(shifted.map((b) => b.depth)).toEqual([0, 1, 2, 0]);
    expect(serializeBlocks(shifted)).toBe("- a\n  - b\n    - c\n- d");
    expect(shiftBlock(blocks, 0, 1)).toBe(blocks);
  });

  it("splits, joins and appends without breaking the markdown", () => {
    const blocks = parseBlocks("# T\n\n- ciao mondo\n  - figlio\n");
    const split = splitBlock(blocks, 1, 4);
    expect(serializeBlocks(split.blocks)).toBe("# T\n\n- ciao\n  - mondo\n  - figlio\n");
    expect(serializeBlocks(joinWithPrevious(split.blocks, 2)!.blocks)).toBe(
      "# T\n\n- ciaomondo\n  - figlio\n",
    );
    expect(serializeBlocks(splitBlock(parseBlocks("- a\n- b"), 0, 1).blocks)).toBe("- a\n- \n- b");
    expect(serializeBlocks(splitBlock(parseBlocks("- leggere #res"), 0, 7).blocks)).toBe(
      "- leggere #res\n- ",
    );
    // The hidden task marker never moves to the new block, nor ends up mid-line on a join.
    const task = parseBlocks("- [ ] chiamare #task ^t-abc\n- dopo");
    expect(serializeBlocks(splitBlock(task, 0, 10).blocks)).toBe(
      "- [ ] chiama ^t-abc\n- re #task\n- dopo",
    );
    expect(serializeBlocks(joinWithPrevious(task, 1)!.blocks)).toBe(
      "- [ ] chiamare #taskdopo ^t-abc",
    );
    expect(serializeBlocks(appendItem(blocks).blocks)).toBe(
      "# T\n\n- ciao mondo\n  - figlio\n- \n",
    );
    expect(hiddenIds(blocks, new Set([blocks[1]!.id])).has(blocks[2]!.id)).toBe(true);
  });
});

describe("markdown rendering", () => {
  const vault = vaultOf("Persone/Kasun.md", "Fonti/UIArc.md");

  it("escapes raw HTML and neutralises unsafe links", () => {
    const html = renderMarkdown(
      "<img src=x onerror=alert(1)>\n\n[a](javascript:alert(1)) <script>x</script>",
      vault,
    );
    expect(html).not.toMatch(/<img|<script|javascript:/i);
    expect(html).toContain("&lt;img");
  });

  it("renders wikilinks as internal links and bare URLs with human titles", () => {
    const html = renderInline(
      "da [[Kasun]] e [[Nuova]] https://inspora.design/posts/run-to-the-hills",
      vault,
    );
    expect(html).toContain('href="#wiki:Persone%2FKasun.md"');
    expect(html).toContain('href="#wiki-new:Nuova"');
    expect(html).toContain(">Run to the hills</a>");
  });

  it("leaves wikilinks inside code untouched", () => {
    expect(renderInline("usa `[[Nome nota]]` così", vault)).toContain("<code>[[Nome nota]]</code>");
  });

  it("a block that is only a [[link]] points to the note, or to a new one", () => {
    expect(linkOnlyTarget(" [[UIArc]] ", vault)?.to).toEqual({
      view: "note",
      path: "Fonti/UIArc.md",
    });
    expect(linkOnlyTarget("[[Nuova]]", vault)?.to).toEqual({ view: "new", title: "Nuova" });
    expect(linkOnlyTarget("vedi [[UIArc]]", vault)).toBeNull();
  });
});

describe("search", () => {
  it("is accent-insensitive and ranks title over body", () => {
    expect(normalize("Perché")).toBe("perche");
    expect(scoreHit("Perché Tana", "supertag", ["perche"])).toBeGreaterThan(
      scoreHit("Logseq", "vedi perché", ["perche"]),
    );
  });

  it("reads tipo and topic filters out of the query", () => {
    expect(parseQuery("#tool")).toMatchObject({ tipo: "Tool", terms: [] });
    expect(parseQuery("tipo:riferimento outliner topic:Design")).toMatchObject({
      terms: ["outliner"],
      topics: ["design"],
    });
  });

  it("snips the line with the first match", () => {
    expect(makeSnippet("---\n- supertag\n- outliner, vedi [[Perché]]", "outliner")).toBe(
      "outliner, vedi Perché",
    );
  });
});

describe("topics", () => {
  const AGENT =
    "---\ntipo: Bookmark\ntags:\n  - design\n  - bookmark\nurl: https://x.dev\n---\n- testo\n";

  it("reads YAML lists, inline lists and comma values, without type names", () => {
    expect(noteTopics(AGENT)).toEqual(["design"]);
    expect(noteTopics('---\ntags: [Video, "#Studio Futuro"]\n---\n')).toEqual([
      "video",
      "studio-futuro",
    ]);
    expect(noteTopics("---\ntags: ai, design\n---\n")).toEqual(["ai", "design"]);
    expect(cleanTopic(" #Design ")).toBe("design");
  });

  it("rewrites the list in place and creates the frontmatter when missing", () => {
    expect(setTopics(AGENT, ["design", "UI kit"])).toBe(
      "---\ntipo: Bookmark\ntags:\n  - design\n  - ui-kit\n  - bookmark\nurl: https://x.dev\n---\n- testo\n",
    );
    expect(setTopics("- ciao\n", ["ai"])).toBe("---\ntags:\n  - ai\n---\n- ciao\n");
  });
});
