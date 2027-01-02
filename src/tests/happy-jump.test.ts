import { describe, expect, it } from "vitest";
import { calculateHappyJump } from "../api/happy-jump";

const candy = { itemId: 1, name: "Lollipop", happyGain: 25, ownedQuantity: 10, unitPrice: 1000, marketQuantity: 100, source: "verified-game-reference" as const, category: "candy" as const, cooldownMinutes: 30 };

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
    expect(plan.projectedHappyAfterEcstasy).toBe(7000);
    expect(plan.feasible).toBe(false);
    expect(plan.warnings.some(w => w.includes("manual"))).toBe(true);
  });
  it("applies only a user-confirmed multiplier and caps the target", () => {
    const plan = calculateHappyJump({ currentHappy: 0, targetHappy: 150000, ecstasyEnabled: false, happyMultiplier: 2, items: [{ ...candy, ownedQuantity: 0 }] });
    expect(plan.targetBeforeEcstasy).toBe(99999);
    expect(plan.lines[0].happyPerItem).toBe(50);
    expect(plan.warnings.some(w => w.includes("Candy modifiers"))).toBe(true);
  });
  it("rounds faction candy gain up and includes manual company bonuses", () => {
    const plan = calculateHappyJump({
      currentHappy: 0, targetHappy: 1000, ecstasyEnabled: false,
      happyMultiplier: 1.5, otherHappyBonus: 1000, candyExtraMultiplier: 1,
      items: [{ ...candy, ownedQuantity: 0, unitPrice: 1000 }]
    });
    expect(plan.otherHappyBonus).toBe(1000);
    expect(plan.happyRequiredBeforeEcstasy).toBe(0);
    expect(plan.projectedHappyBeforeEcstasy).toBe(1000);
    expect(plan.lines).toHaveLength(0);
  });
  it("rounds fractional candy modifiers upward and counts booster cooldown", () => {
    const plan = calculateHappyJump({
      currentHappy: 0, targetHappy: 38, ecstasyEnabled: false,
      happyMultiplier: 1.5, candyExtraMultiplier: 1, items: [{ ...candy, ownedQuantity: 1, unitPrice: 1000 }]
    });
    expect(plan.lines[0].happyPerItem).toBe(38);
    expect(plan.boosterCooldownMinutes).toBe(30);
  });
  it("uses minimum total market cost rather than a greedy value-per-happy ratio", () => {
    const plan = calculateHappyJump({
      currentHappy: 0, targetHappy: 10, ecstasyEnabled: false, happyMultiplier: 1,
      items: [
        { itemId: 10, name: "Six happy", happyGain: 6, ownedQuantity: 0, unitPrice: 5, marketQuantity: 100, source: "manual", category: "candy" },
        { itemId: 11, name: "Ten happy", happyGain: 10, ownedQuantity: 0, unitPrice: 9, marketQuantity: 100, source: "manual", category: "candy" }
      ]
    });
    expect(plan.totalCost).toBe(9);
    expect(plan.lines).toHaveLength(1);
    expect(plan.lines[0].itemId).toBe(11);
  });
  it("reduces candy cooldown but leaves special-item cooldown unchanged", () => {
    const plan = calculateHappyJump({
      currentHappy: 0, targetHappy: 525, ecstasyEnabled: false, happyMultiplier: 1,
      boosterCooldownReduction: 0.25,
      items: [
        { itemId: 99, name: "Feathery Hotel Coupon", happyGain: 500, ownedQuantity: 1, unitPrice: 0, source: "verified-game-reference", category: "special", cooldownMinutes: 360 },
        { itemId: 100, name: "Lollipop", happyGain: 25, ownedQuantity: 1, unitPrice: 0, source: "verified-game-reference", category: "candy", cooldownMinutes: 30 }
      ]
    });
    expect(plan.boosterCooldownMinutes).toBe(383);
    expect(plan.feasible).toBe(true);
  });
  it("compares the full planned purchase cost with the optional cash budget", () => {
    const within = calculateHappyJump({ currentHappy: 0, targetHappy: 50, ecstasyEnabled: false, happyMultiplier: 1, cashBudget: 2500, additionalCost: 500, items: [{ ...candy, ownedQuantity: 0, unitPrice: 1000, marketQuantity: 100 }] });
    expect(within.estimatedTotalCost).toBe(2500);
    expect(within.budgetConfigured).toBe(true);
    expect(within.withinBudget).toBe(true);
    expect(within.feasible).toBe(true);
    const over = calculateHappyJump({ currentHappy: 0, targetHappy: 50, ecstasyEnabled: false, happyMultiplier: 1, cashBudget: 2000, additionalCost: 500, items: [{ ...candy, ownedQuantity: 0, unitPrice: 1000, marketQuantity: 100 }] });
    expect(over.budgetShortfall).toBe(500);
    expect(over.withinBudget).toBe(false);
    expect(over.feasible).toBe(false);
  });
  it("does not treat a lowest-price listing as unlimited stock", () => {
    const plan = calculateHappyJump({ currentHappy: 0, targetHappy: 100, ecstasyEnabled: false, happyMultiplier: 1,
      items: [{ ...candy, happyGain: 25, ownedQuantity: 0, unitPrice: 10, marketQuantity: 2 }] });
    expect(plan.lines[0].quantityToBuy).toBe(2);
    expect(plan.lines[0].subtotal).toBe(20);
    expect(plan.lines[0].priceKnown).toBe(true);
    expect(plan.feasible).toBe(false);
  });
  it("reports infeasible plans when no eligible items are configured", () => {
    const plan = calculateHappyJump({ currentHappy: 0, targetHappy: 1000, ecstasyEnabled: false, happyMultiplier: 1, items: [] });
    expect(plan.feasible).toBe(false);
  });
});

describe("cooldown-aware planning",()=>{
 it("chooses a priced alternative that fits the observed booster window",()=>{
   const inefficient={...candy,happyGain:50,ownedQuantity:20,unitPrice:5,marketQuantity:100};
   const efficient={...candy,itemId:2,name:"Efficient",happyGain:500,ownedQuantity:0,unitPrice:1000,marketQuantity:4,cooldownMinutes:60};
   const plan=calculateHappyJump({currentHappy:0,targetHappy:500,ecstasyEnabled:false,happyMultiplier:1,boosterRoomMinutes:60,items:[inefficient,efficient]});
   expect(plan.feasible).toBe(true);expect(plan.boosterCooldownMinutes).toBeLessThanOrEqual(60);
   expect(plan.lines.find(l=>l.itemId===2)?.quantityToBuy).toBe(1);
 });
 it("does not falsely mark a priced plan as ready without cooldown room",()=>{
  const plan=calculateHappyJump({currentHappy:0,targetHappy:100,ecstasyEnabled:false,happyMultiplier:1,boosterRoomMinutes:30,items:[candy]});
  expect(plan.feasible).toBe(false);expect(plan.warnings.join(" ")).toContain("booster cooldown");
 });
});
