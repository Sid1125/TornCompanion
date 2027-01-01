import { describe, expect, it } from "vitest";
import { calculateEnergyPrep } from "../api/energy-prep";

describe("energy preparation calculator", () => {
  it("calculates the number of 250-energy Xanax needed to reach the target", () => {
    expect(calculateEnergyPrep(0, 1000)).toEqual({
      currentEnergy: 0, targetEnergy: 1000, energyGap: 1000,
      xanaxNeeded: 4, xanaxOwnedUsed: 0, xanaxToBuy: 4, estimatedCost: 0, priceKnown: false, xanaxHappyBonus: 300, projectedEnergy: 1000, overflowEnergy: 0, feasible: true
    });
  });
  it("avoids suggesting unnecessary energy when already at target", () => {
    expect(calculateEnergyPrep(500, 500).xanaxNeeded).toBe(0);
    expect(calculateEnergyPrep(500, 1000, 250, 1, 100000)).toMatchObject({ xanaxNeeded: 2, xanaxOwnedUsed: 1, xanaxToBuy: 1, estimatedCost: 100000, priceKnown: true, xanaxHappyBonus: 150 });
  });
  it("caps the displayed target but marks an impossible requested target infeasible", () => {
    const result = calculateEnergyPrep(500, 1200);
    expect(result.targetEnergy).toBe(1000);
    expect(result.feasible).toBe(false);
  });
  it("caps the target and reports overflow", () => {
    const result = calculateEnergyPrep(900, 1000);
    expect(result.xanaxNeeded).toBe(1);
    expect(result.projectedEnergy).toBe(1000);
    expect(result.overflowEnergy).toBe(150);
  });
});
