import { describe, expect, it } from "vite-plus/test";

import { resolveQuackEnvironmentId } from "./quack.ts";

describe("resolveQuackEnvironmentId", () => {
  const connected = ["local", "vps"];

  it("uses the fallback when nothing is chosen", () => {
    expect(resolveQuackEnvironmentId(null, connected, "local")).toBe("local");
  });

  it("uses the chosen environment while it is connected", () => {
    expect(resolveQuackEnvironmentId("vps", connected, "local")).toBe("vps");
  });

  it("falls back when the chosen environment is no longer connected", () => {
    expect(resolveQuackEnvironmentId("gone", connected, "local")).toBe("local");
  });

  it("returns null when nothing is connected", () => {
    expect(resolveQuackEnvironmentId("vps", [], null)).toBeNull();
  });
});
