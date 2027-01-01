import { describe, expect, it } from "vitest";
import { calculateJumpPlan } from "../api/jump-planner";

describe("manual jump plan calculator", () => {
  it("calculates energy gap, quantities and item spend", () => {
    const result = calculateJumpPlan({
      currentEnergy: 150, targetEnergy: 1000, cashBudget: 500000,
      items: [
        { id: "a", name: "Item A", quantity: 2, unitPrice: 100000 },
        { id: "b", name: "Item B", quantity: 1, unitPrice: 50000 }
      ]
    });
    expect(result).toEqual({
      energyGap: 850, itemCount: 3, totalCost: 250000,
      remainingBudget: 250000, withinBudget: true
    });
  });
  it("flags over-budget plans and handles negative numbers safely", () => {
    const result = calculateJumpPlan({
      currentEnergy: -10, targetEnergy: 100, cashBudget: 10,
      items: [{ id: "a", name: "Item A", quantity: 2, unitPrice: 20 }]
    });
    expect(result.energyGap).toBe(100);
    expect(result.totalCost).toBe(40);
    expect(result.remainingBudget).toBe(-30);
    expect(result.withinBudget).toBe(false);
  });
  it("does not count unnamed placeholder rows", () => {
    const result = calculateJumpPlan({
      currentEnergy: 100, targetEnergy: 100, cashBudget: 0,
      items: [{ id: "a", name: " ", quantity: 99, unitPrice: 999 }]
    });
    expect(result.itemCount).toBe(0);
    expect(result.totalCost).toBe(0);
  });
});
