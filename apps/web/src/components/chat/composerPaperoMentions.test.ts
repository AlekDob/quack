import type { Papero } from "@t3tools/contracts/quack/paperi";
import { describe, expect, it } from "vite-plus/test";

import { matchComposerPaperoItems } from "./composerPaperoMentions";

const papero = (id: string, name: string) => ({ id, name, threadId: `thread-${id}` }) as Papero;
const paperi = [papero("1", "Mila"), papero("2", "Nerd Bot")];
const match = (query: string, activeThreadId: string | null = "thread-x") =>
  matchComposerPaperoItems({ paperi, activeThreadId, query, description: "Duck" }).map(
    (item) => item.label,
  );

describe("matchComposerPaperoItems", () => {
  it("matches the start of any word in the name", () => {
    expect(match("")).toEqual(["Mila", "Nerd Bot"]);
    expect(match("bo")).toEqual(["Nerd Bot"]);
    expect(match("ila")).toEqual([]);
  });

  it("offers no Duck inside a Duck's own chat", () => {
    expect(match("", "thread-1")).toEqual([]);
  });
});
