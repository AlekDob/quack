import { describe, expect, it } from "vite-plus/test";

import { parseInline } from "./markdown";
import { applyMention, mentionOptions, mentionQuery, parseMentionHref } from "./mentions";

const kyron = {
  ref: { kind: "project" as const, environmentId: "vps", projectId: "p1" },
  label: "Kyron",
  detail: "Quack VPS",
};
const jack = { ref: { kind: "papero" as const, paperoId: "d1" }, label: "Jack", detail: "Papero" };

describe("mentionQuery", () => {
  it("opens after a lone @ and follows the typed word", () => {
    expect(mentionQuery("i siti di @", 11)).toEqual({ start: 10, query: "" });
    expect(mentionQuery("i siti di @Ky", 13)).toEqual({ start: 10, query: "Ky" });
  });

  it("stays closed inside an email", () => {
    expect(mentionQuery("scrivi a mario@kyron", 20)).toBeNull();
  });
});

describe("mentions", () => {
  it("matches prefixes before contained text", () => {
    expect(mentionOptions([jack, kyron], "k").map((o) => o.label)).toEqual(["Kyron", "Jack"]);
  });

  it("writes a markdown link that renders back as the same mention", () => {
    const next = applyMention("i siti di @Ky", { start: 10, query: "Ky" }, 13, kyron);
    expect(next.text).toBe("i siti di [@Kyron](quack:project/vps:p1) ");
    expect(next.caret).toBe(next.text.length);
    expect(parseInline(next.text)[1]).toEqual({ kind: "mention", ref: kyron.ref, label: "Kyron" });
  });

  it("reads a Papero href and ignores other links", () => {
    expect(parseMentionHref("quack:papero/d1")).toEqual(jack.ref);
    expect(parseMentionHref("https://kyronedu.it")).toBeNull();
  });
});
