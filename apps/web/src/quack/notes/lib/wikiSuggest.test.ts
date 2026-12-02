import { describe, expect, it } from "vite-plus/test";

import { applyWiki, wikiOptions, wikiQuery } from "./wikiSuggest";

describe("wikiQuery", () => {
  it("opens after [[ and follows the typed title", () => {
    expect(wikiQuery("vedi [[", 7)).toEqual({ start: 5, query: "" });
    expect(wikiQuery("vedi [[Kyr", 10)).toEqual({ start: 5, query: "Kyr" });
  });

  it("closes once the link is closed or the alias starts", () => {
    expect(wikiQuery("vedi [[Kyron]] ", 15)).toBeNull();
    expect(wikiQuery("vedi [[Kyron|il", 15)).toBeNull();
  });
});

describe("wikiOptions", () => {
  const titles = ["Kyron", "Studio Kyron", "Virgilio"];

  it("lists prefix matches first and offers a missing title as a new note", () => {
    expect(wikiOptions(titles, "ky")).toEqual([
      { title: "Kyron", isNew: false },
      { title: "Studio Kyron", isNew: false },
      { title: "ky", isNew: true },
    ]);
  });

  it("does not offer a new note for an existing title", () => {
    expect(wikiOptions(titles, "virgilio")).toEqual([{ title: "Virgilio", isNew: false }]);
  });
});

describe("applyWiki", () => {
  it("closes the link and leaves the caret after it", () => {
    const next = applyWiki("vedi [[Kyr", { start: 5, query: "Kyr" }, 10, {
      title: "Kyron",
      isNew: false,
    });
    expect(next).toEqual({ text: "vedi [[Kyron]] ", caret: 15 });
  });

  it("eats brackets the editor or the user already closed", () => {
    const next = applyWiki("vedi [[Kyr]] ora", { start: 5, query: "Kyr" }, 10, {
      title: "Kyron",
      isNew: false,
    });
    expect(next.text).toBe("vedi [[Kyron]] ora");
  });
});
