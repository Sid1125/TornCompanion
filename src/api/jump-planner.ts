export interface PlannedItem {
  id: string;
  name: string;
  quantity: number;
  unitPrice: number;
}
export interface JumpPlanInput {
  currentEnergy: number;
  targetEnergy: number;
  cashBudget: number;
  items: PlannedItem[];
}
export interface JumpPlanSummary {
  energyGap: number;
  itemCount: number;
  totalCost: number;
  remainingBudget: number;
  withinBudget: boolean;
}
function nonNegative(value: number): number {
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}
/** Arithmetic from player-entered values only; no game-effect assumptions. */
export function calculateJumpPlan(input: JumpPlanInput): JumpPlanSummary {
  const currentEnergy = nonNegative(input.currentEnergy);
  const targetEnergy = nonNegative(input.targetEnergy);
  const cashBudget = nonNegative(input.cashBudget);
  const items = input.items.filter(item => item.name.trim().length > 0);
  const totalCost = items.reduce((sum, item) => sum + nonNegative(item.quantity) * nonNegative(item.unitPrice), 0);
  return {
    energyGap: Math.max(0, targetEnergy - currentEnergy),
    itemCount: items.reduce((sum, item) => sum + nonNegative(item.quantity), 0),
    totalCost,
    remainingBudget: cashBudget - totalCost,
    withinBudget: totalCost <= cashBudget
  };
}
