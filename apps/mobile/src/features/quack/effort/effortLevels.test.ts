import type { ModelCapabilities } from "@t3tools/contracts/model";
import { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import { describe, expect, it } from "vite-plus/test";

import { EFFORT_STEP_PX, effortIndexAt, resolveEffortLevels } from "./effortLevels";

const capabilities: ModelCapabilities = {
  optionDescriptors: [
    {
      id: "effort",
      label: "Reasoning",
      type: "select",
      options: [
        { id: "low", label: "Low" },
        { id: "medium", label: "Medium" },
        { id: "high", label: "High", isDefault: true },
        { id: "ultrathink", label: "Ultrathink" },
      ],
      promptInjectedValues: ["ultrathink"],
    },
    { id: "fastMode", label: "Fast mode", type: "boolean" },
  ],
};
const levelsFor = (options: ReadonlyArray<{ id: string; value: string | boolean }>, prompt = "") =>
  resolveEffortLevels({
    capabilities,
    selection: { instanceId: ProviderInstanceId.make("claudeAgent"), model: "opus", options },
    reportedSelection: null,
    prompt,
  });

describe("effort scrub", () => {
  it("offers pickable levels from the current one and keeps the other options", () => {
    const levels = levelsFor([
      { id: "effort", value: "medium" },
      { id: "fastMode", value: true },
    ]);
    expect(levels?.choices.map((choice) => choice.id)).toEqual(["low", "medium", "high"]);
    expect(levels?.index).toBe(1);
    expect(levels?.optionsFor("high")).toEqual([
      { id: "effort", value: "high" },
      { id: "fastMode", value: true },
    ]);
    expect(levelsFor([])?.index).toBe(2);
    expect(levelsFor([], "Ultrathink: fix it")).toBeNull();
  });

  it("steps with the finger, ignores small moves and stops at the ends", () => {
    expect(effortIndexAt(1, EFFORT_STEP_PX - 1, 3)).toBe(1);
    expect(effortIndexAt(1, EFFORT_STEP_PX, 3)).toBe(2);
    expect(effortIndexAt(1, -EFFORT_STEP_PX, 3)).toBe(0);
    expect(effortIndexAt(1, 900, 3)).toBe(2);
    expect(effortIndexAt(1, -900, 3)).toBe(0);
  });
});
