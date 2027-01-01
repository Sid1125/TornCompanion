export interface HappyItemOption {
  itemId: number;
  name: string;
  happyGain: number;
  ownedQuantity: number;
  unitPrice: number;
  source: "verified-game-reference" | "manual";
  category?: "candy" | "booster";
}
export interface HappyJumpInput {
  currentHappy: number;
  targetHappy: number;
  ecstasyEnabled: boolean;
  happyMultiplier: number;
  items: HappyItemOption[];
}
export interface HappyJumpLine {
  itemId: number;
  name: string;
  quantityOwnedUsed: number;
  quantityToBuy: number;
  unitPrice: number;
  subtotal: number;
  happyPerItem: number;
  priceKnown: boolean;
}
export interface HappyJumpPlan {
  targetBeforeEcstasy: number;
  happyRequiredBeforeEcstasy: number;
  plannedHappyGain: number;
  projectedHappyBeforeEcstasy: number;
  projectedHappyAfterEcstasy: number;
  totalCost: number;
  lines: HappyJumpLine[];
  warnings: string[];
  feasible: boolean;
}
const safe = (value: number) => Number.isFinite(value) ? Math.max(0, value) : 0;

/**
 * Plans against verified base happy effects plus a user-confirmed combined
 * multiplier. Inventory is consumed before purchases. It does not use or buy
 * anything; it only estimates a manual preparation list.
 */
export function calculateHappyJump(input: HappyJumpInput): HappyJumpPlan {
  const currentHappy = safe(input.currentHappy);
  const targetHappy = Math.min(99999, safe(input.targetHappy));
  const multiplier = Number.isFinite(input.happyMultiplier) && input.happyMultiplier > 0
    ? input.happyMultiplier : 1;
  const targetBeforeEcstasy = input.ecstasyEnabled ? Math.ceil(targetHappy / 2) : targetHappy;
  const happyRequiredBeforeEcstasy = Math.max(0, targetBeforeEcstasy - currentHappy);
  let remaining = happyRequiredBeforeEcstasy;
  const warnings: string[] = [];
  const lines: HappyJumpLine[] = [];
  const items = input.items
    .filter(item => item.itemId > 0 && item.name.trim() && item.happyGain > 0)
    .map(item => ({
      ...item,
      happyPerItem: Math.max(1, Math.floor(item.happyGain * (item.category === "candy" ? multiplier : 1))),
      ownedQuantity: Math.floor(safe(item.ownedQuantity)),
      unitPrice: safe(item.unitPrice)
    }));
  // First consume items already owned. Among owned items, prefer larger
  // happiness per item to minimise the number of clicks/items consumed.
  const ownedFirst = [...items].sort((a, b) => b.happyPerItem - a.happyPerItem);
  const purchaseFirst = [...items]
    .filter(item => item.unitPrice > 0)
    .sort((a, b) => (a.unitPrice / a.happyPerItem) - (b.unitPrice / b.happyPerItem));
  const quantities = new Map<number, { owned: number; buy: number; item: typeof items[number] }>();
  for (const item of ownedFirst) {
    if (remaining <= 0) break;
    const ownedUsed = Math.min(Math.ceil(remaining / item.happyPerItem), item.ownedQuantity);
    if (ownedUsed > 0) {
      quantities.set(item.itemId, { owned: ownedUsed, buy: 0, item });
      remaining = Math.max(0, remaining - ownedUsed * item.happyPerItem);
    }
  }
  const unpriced = new Map<number, number>();
  for (const item of purchaseFirst) {
    if (remaining <= 0) break;
    const needed = Math.ceil(remaining / item.happyPerItem);
    const existing = quantities.get(item.itemId);
    quantities.set(item.itemId, { owned: existing?.owned ?? 0, buy: needed, item });
    remaining = Math.max(0, remaining - needed * item.happyPerItem);
  }
  // Items without a current market quote are never treated as free.
  if (remaining > 0) {
    for (const item of items.filter(candidate => candidate.unitPrice <= 0)) {
      if (remaining <= 0) break;
      const alreadyUsed = quantities.get(item.itemId)?.owned ?? 0;
      const needed = Math.ceil(remaining / item.happyPerItem);
      const buy = Math.max(0, needed);
      if (buy > 0) {
        unpriced.set(item.itemId, buy);
        quantities.set(item.itemId, { owned: alreadyUsed, buy: 0, item });
        remaining = Math.max(0, remaining - buy * item.happyPerItem);
      }
    }
  }
  for (const { owned, buy, item } of quantities.values()) {
    const unpricedQuantity = unpriced.get(item.itemId) ?? 0;
    const quantityToBuy = buy + unpricedQuantity;
    lines.push({
      itemId: item.itemId,
      name: item.name,
      quantityOwnedUsed: owned,
      quantityToBuy,
      unitPrice: item.unitPrice,
      subtotal: buy * item.unitPrice,
      happyPerItem: item.happyPerItem,
      priceKnown: item.unitPrice > 0 || quantityToBuy === 0
    });
  }
  const plannedHappyGain = lines.reduce((sum, line) => sum + (line.quantityOwnedUsed + line.quantityToBuy) * line.happyPerItem, 0);
  const projectedHappyBeforeEcstasy = currentHappy + plannedHappyGain;
  const projectedHappyAfterEcstasy = input.ecstasyEnabled ? Math.min(99999, projectedHappyBeforeEcstasy * 2) : projectedHappyBeforeEcstasy;
  const totalCost = lines.reduce((sum, line) => sum + line.subtotal, 0);
  const hasUnpricedPurchases = lines.some(line => line.quantityToBuy > 0 && !line.priceKnown);
  if (input.ecstasyEnabled) warnings.push("Ecstasy is a manual, optional action. Check drug cooldown, overdose risk and current game conditions yourself.");
  if (multiplier !== 1) warnings.push("The happiness multiplier is user-confirmed. Verify faction, book, event and company effects before relying on it.");
  if (hasUnpricedPurchases) warnings.push("Some required items have no market quote. They are not treated as free; fetch a quote before relying on the total.");
  if (remaining > 0) warnings.push("Available configured items cannot reach the requested target.");
  if (targetHappy >= 99999) warnings.push("99,999 is the temporary happiness cap; excess happiness can be lost at the next quarter-hour reset.");
  return {
    targetBeforeEcstasy, happyRequiredBeforeEcstasy, plannedHappyGain,
    projectedHappyBeforeEcstasy, projectedHappyAfterEcstasy, totalCost,
    lines, warnings, feasible: remaining <= 0 && !hasUnpricedPurchases
  };
}
