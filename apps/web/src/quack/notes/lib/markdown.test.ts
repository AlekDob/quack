import { describe, expect, it } from "vite-plus/test";

import { humanTitleFromUrl, linkOnlyTitle, parseInline, parseMarkdownBlocks } from "./markdown";
import { isNotesEmbed, notesViewOf, validateNotesSearch } from "./notesSearch";

describe("parseInline", () => {
  it("reads wiki links with alias and heading", () => {
    expect(parseInline("see [[Mario Rossi#Work|Mario]] now")).toEqual([
      { kind: "text", text: "see " },
      { kind: "wiki", title: "Mario Rossi", label: "Mario" },
      { kind: "text", text: " now" },
    ]);
  });

  it("nests marks and keeps code literal", () => {
    expect(parseInline("**bold _x_** `[[no]]`")).toEqual([
      {
        kind: "strong",
        children: [
          { kind: "text", text: "bold " },
          { kind: "em", children: [{ kind: "text", text: "x" }] },
        ],
      },
      { kind: "text", text: " " },
      { kind: "code", text: "[[no]]" },
    ]);
  });

  it("never links unsafe hrefs and titles bare URLs", () => {
    expect(parseInline("[x](javascript:alert(1))")[0]).toEqual({
      kind: "text",
      text: "[x](javascript:alert(1)",
    });
    expect(parseInline("go https://example.com/my-post.html.")).toEqual([
      { kind: "text", text: "go " },
      { kind: "link", href: "https://example.com/my-post.html", label: "My post" },
      { kind: "text", text: "." },
    ]);
  });

  it("keeps snake_case words as text", () => {
    expect(parseInline("a_b_c")).toEqual([{ kind: "text", text: "a_b_c" }]);
  });
});

describe("parseMarkdownBlocks", () => {
  it("splits headings, paragraphs, quotes and fenced code", () => {
    expect(parseMarkdownBlocks("# T\none\ntwo\n\nthree\n> q\n```\n# x\n```\n---")).toEqual([
      { kind: "heading", level: 1, text: "T" },
      { kind: "paragraph", text: "one\ntwo" },
      { kind: "paragraph", text: "three" },
      { kind: "quote", text: "q" },
      { kind: "code", text: "# x" },
      { kind: "hr" },
    ]);
  });
});

describe("helpers", () => {
  it("knows a link-only block and social URLs", () => {
    expect(linkOnlyTitle(" [[Note|n]] ")).toBe("Note");
    expect(linkOnlyTitle("[[A]] and more")).toBeNull();
    expect(humanTitleFromUrl("https://x.com/alek/status/1")).toBe("@alek · X");
  });

  it("reads the Notes search params, embed included", () => {
    const search = validateNotesSearch({
      path: "Daily/2026-12-01.md",
      b: "0.1",
      embed: 1,
      view: "nope",
    });
    expect(search).toEqual({ path: "Daily/2026-12-01.md", b: "0.1", embed: true });
    expect(notesViewOf(search)).toBe("note");
    expect(notesViewOf({ view: "graph" })).toBe("graph");
    expect(notesViewOf(validateNotesSearch({ view: "tasks" }))).toBe("tasks");
    expect(notesViewOf({ view: "calendar", embed: true })).toBe("journals");
    expect(isNotesEmbed({ pathname: "/notes", search: { embed: "1" } })).toBe(true);
    expect(isNotesEmbed({ pathname: "/tasks", search: { embed: 1 } })).toBe(false);
  });
});

describe("inline #tags", () => {
  it("turns #tags after a space or at the start into tag tokens", () => {
    expect(parseInline("#idea e [x](https://a.it) #resource")).toEqual([
      { kind: "tag", tag: "idea" },
      { kind: "text", text: " e " },
      { kind: "link", href: "https://a.it", label: "x" },
      { kind: "text", text: " " },
      { kind: "tag", tag: "resource" },
    ]);
  });

  it("leaves a#b and a # glued to a link as text", () => {
    expect(parseInline("a#b")).toEqual([{ kind: "text", text: "a#b" }]);
    expect(parseInline("[x](https://a.it)#z")).toEqual([
      { kind: "link", href: "https://a.it", label: "x" },
      { kind: "text", text: "#z" },
    ]);
  });
});
