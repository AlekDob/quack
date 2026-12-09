import { assert, describe, it } from "@effect/vitest";

import { findPreviewImage, isPublicUrl } from "./linkPreview.ts";

describe("findPreviewImage", () => {
  it("prefers og:image, then the site icon, as absolute http(s) URLs", () => {
    const page = "https://a.com/post/1";
    const og = `<meta property="og:image" content="/img/cover.png"><link rel="icon" href="/f.ico">`;
    assert.strictEqual(findPreviewImage(og, page), "https://a.com/img/cover.png");
    assert.strictEqual(
      findPreviewImage(`<link rel='icon' href='/f.ico'>`, page),
      "https://a.com/f.ico",
    );
    assert.isNull(findPreviewImage(`<meta property="og:image" content="javascript:x">`, page));
    assert.isNull(findPreviewImage("<p>nothing</p>", page));
  });
});

describe("isPublicUrl", () => {
  it("lets only public web pages through", () => {
    assert.isTrue(isPublicUrl("https://effect.website/docs"));
    for (const url of [
      "http://localhost:3000",
      "http://192.168.1.2",
      "http://10.0.0.1",
      "file:///etc/passwd",
      "http://[::1]/",
    ])
      assert.isFalse(isPublicUrl(url), url);
  });
});
