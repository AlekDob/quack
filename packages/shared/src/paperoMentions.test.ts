import { describe, expect, it } from "vite-plus/test";

import {
  collectPaperoMentions,
  formatPaperoMention,
  parsePaperoMentionHref,
  paperoMentionsToPlainText,
} from "./paperoMentions.ts";

describe("paperoMentions", () => {
  it("round-trips a name with brackets and backslashes", () => {
    const source = formatPaperoMention({ id: "p-1", name: "Mi]la\\ [x]" });
    expect(source).toBe("[Duck: Mi\\]la\\\\ \\[x\\]](duck:p-1)");
    expect(collectPaperoMentions(`ask ${source} now`)).toEqual([
      { paperoId: "p-1", name: "Mi]la\\ [x]", source, start: 4, end: 4 + source.length },
    ]);
  });

  it("ignores other links and reads plain text", () => {
    const text = "[Mila](duck:p-1) and [Duck: Nerd](duck:p-2)";
    expect(collectPaperoMentions(text).map((mention) => mention.paperoId)).toEqual(["p-2"]);
    expect(paperoMentionsToPlainText(text)).toBe("[Mila](duck:p-1) and Nerd");
    expect(parsePaperoMentionHref("duck:p-2")).toBe("p-2");
    expect(parsePaperoMentionHref("https://x")).toBeNull();
  });
});
