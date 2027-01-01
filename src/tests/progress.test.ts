import { describe, expect, it } from "vitest";
import { calculateGoalProgress, calculateStatDelta } from "../api/progress";

describe("progress calculations", () => {
  it("calculates a bounded SYM goal progress value", () => {
    expect(calculateGoalProgress(75, 300)).toEqual({ current: 75, target: 300, remaining: 225, percent: 25, complete: false });
    expect(calculateGoalProgress(400, 300).complete).toBe(true);
  });
  it("computes training deltas without mutating source snapshots", () => {
    expect(calculateStatDelta({ strength: 100, defense: 200 }, { strength: 150, speed: 10 }))
      .toEqual({ strength: 50, defense: -200, speed: 10 });
  });
});
