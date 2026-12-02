import { describe, expect, it } from "vite-plus/test";

import { isQuackServerUnreachable, resolveQuackEnvironmentId } from "./quack.ts";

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

  it("waits instead of falling back while the choice or the linked list is loading", () => {
    expect(resolveQuackEnvironmentId("vps", ["local"], "local", false)).toBeNull();
  });

  it("returns null when nothing is connected", () => {
    expect(resolveQuackEnvironmentId("vps", [], null)).toBeNull();
  });
});

describe("isQuackServerUnreachable", () => {
  const connection = (
    phase: "connected" | "connecting" | "reconnecting" | "offline",
    error: string | null = null,
  ) => ({ phase, error, traceId: null }) as const;

  it("waits while connecting and on a retry without a failure", () => {
    expect(isQuackServerUnreachable(connection("connecting"))).toBe(false);
    expect(isQuackServerUnreachable(connection("reconnecting"))).toBe(false);
  });

  it("reports an offline server and a retry that keeps failing", () => {
    expect(isQuackServerUnreachable(connection("offline"))).toBe(true);
    expect(isQuackServerUnreachable(connection("reconnecting", "401"))).toBe(true);
  });

  it("does not count a device waiting for approval", () => {
    expect(
      isQuackServerUnreachable({
        ...connection("reconnecting", "approve"),
        awaitingApproval: true,
      }),
    ).toBe(false);
  });
});
