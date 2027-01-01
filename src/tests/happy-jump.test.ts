import { describe, expect, it } from "vitest";
import { calculateHappyJump } from "../api/happy-jump";

const candy = { itemId: 1, name: "Lollipop", happyGain: 25, ownedQuantity: 10, unitPrice: 1000, source: "verified-game-reference" as const };

describe("verified happy jump planner", () => {
  it("uses owned items before estimating purchases", () => {
    const plan = calculateHappyJump({ currentHappy: 100, targetHappy: 500, ecstasyEnabled: false, happyMultiplier: 1, items: [candy] });
    expect(plan.feasible).toBe(true);
    expect(plan.lines[0].quantityOwnedUsed).toBe(10);
    expect(plan.lines[0].quantityToBuy).toBe(6);
    expect(plan.totalCost).toBe(6000);
    expect(plan.projectedHappyAfterEcstasy).toBe(500);
  });
  it("plans the pre-ecstasy target without performing any action", () => {
    const plan = calculateHappyJump({ currentHappy: 1000, targetHappy: 10000, ecstasyEnabled: true, happyMultiplier: 1, items: [{ ...candy, ownedQuantity: 0 }] });
    expect(plan.targetBeforeEcstasy).toBe(5000);
    expect(plan.happyRequiredBeforeEcstasy).toBe(4000);
    expect(plan.projectedHappyAfterEcstasy).toBe(10000);
    expect(plan.warnings.some(w => w.includes("manual"))).toBe(true);
  });
  it("applies only a user-confirmed multiplier and caps the target", () => {
    const plan = calculateHappyJump({ currentHappy: 0, targetHappy: 150000, ecstasyEnabled: false, happyMultiplier: 2, items: [{ ...candy, ownedQuantity: 0 }] });
    expect(plan.targetBeforeEcstasy).toBe(99999);
    expect(plan.lines[0].happyPerItem).toBe(50);
    expect(plan.warnings.some(w => w.includes("multiplier"))).toBe(true);
  });
  it("reports infeasible plans when configured items are insufficient", () => {
    const plan = calculateHappyJump({ currentHappy: 0, targetHappy: 1000, ecstasyEnabled: false, happyMultiplier: 1, items: [{ ...candy, ownedQuantity: 1 }] });
    expect(plan.feasible).toBe(false);
  });
});
