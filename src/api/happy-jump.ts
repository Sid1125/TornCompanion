export interface HappyItemOption {
  itemId: number;
  name: string;
  happyGain: number;
  ownedQuantity: number;
  unitPrice: number;
  source: "verified-game-reference" | "manual";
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
      happyPerItem: Math.max(1, Math.floor(item.happyGain * multiplier)),
      ownedQuantity: Math.floor(safe(item.ownedQuantity)),
      unitPrice: safe(item.unitPrice)
    }))
    .sort((a, b) => {
      const aCost = a.unitPrice / a.happyPerItem;
      const bCost = b.unitPrice / b.happyPerItem;
      return aCost - bCost || b.happyPerItem - a.happyPerItem;
    });

  for (const item of items) {
    if (remaining <= 0) break;
    const needed = Math.ceil(remaining / item.happyPerItem);
    const ownedUsed = Math.min(needed, item.ownedQuantity);
    const toBuy = needed - ownedUsed;
    const gain = needed * item.happyPerItem;
    lines.push({
      itemId: item.itemId,
      name: item.name,
      quantityOwnedUsed: ownedUsed,
      quantityToBuy: toBuy,
      unitPrice: item.unitPrice,
      subtotal: toBuy * item.unitPrice,
      happyPerItem: item.happyPerItem
    });
    remaining = Math.max(0, remaining - gain);
  }

  const plannedHappyGain = lines.reduce((sum, line) => sum + (line.quantityOwnedUsed + line.quantityToBuy) * line.happyPerItem, 0);
  const projectedHappyBeforeEcstasy = currentHappy + plannedHappyGain;
  const projectedHappyAfterEcstasy = input.ecstasyEnabled ? Math.min(99999, projectedHappyBeforeEcstasy * 2) : projectedHappyBeforeEcstasy;
  const totalCost = lines.reduce((sum, line) => sum + line.subtotal, 0);
  if (input.ecstasyEnabled) warnings.push("Ecstasy is a manual, optional action. Check drug cooldown, overdose risk and current game conditions yourself.");
  if (multiplier !== 1) warnings.push("The happiness multiplier is user-confirmed. Verify faction, book, event and company effects before relying on it.");
  if (remaining > 0) warnings.push("Available configured items cannot reach the requested target.");
  if (targetHappy >= 99999) warnings.push("99,999 is the temporary happiness cap; excess happiness can be lost at the next quarter-hour reset.");
  return {
    targetBeforeEcstasy, happyRequiredBeforeEcstasy, plannedHappyGain,
    projectedHappyBeforeEcstasy, projectedHappyAfterEcstasy, totalCost,
    lines, warnings, feasible: remaining <= 0
  };
}
