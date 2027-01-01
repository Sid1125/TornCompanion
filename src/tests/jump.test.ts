import { describe, expect, it } from "vitest";
import { getJumpProgress, toggleJumpStep, transitionJump } from "../shared/jump";
import type { JumpPlan } from "../shared/types";

describe("jump checklist helpers", () => {
  it("toggles a step without duplicates", () => {
    expect(toggleJumpStep(["check-resources"], "check-resources", true)).toEqual(["check-resources"]);
    expect(toggleJumpStep(["check-resources"], "prepare-energy", true)).toEqual(["check-resources", "prepare-energy"]);
  });

  it("calculates progress from valid unique steps", () => {
    expect(getJumpProgress(["check-resources", "check-resources", "prepare-energy", "not-a-step"])).toBe(33);
  });

  it("rejects impossible state transitions", () => {
    const plan: JumpPlan = {
      id: "test", presetId: "standard", stage: "draft",
      createdAt: 1, updatedAt: 1, completedSteps: []
    };
    expect(() => transitionJump(plan, "completed")).toThrow("Invalid jump transition");
    expect(transitionJump(plan, "preparing", 2).updatedAt).toBe(2);
  });
});
