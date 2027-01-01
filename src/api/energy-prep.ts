export interface EnergyPrepPlan {
  currentEnergy: number;
  targetEnergy: number;
  energyGap: number;
  xanaxNeeded: number;
  xanaxOwnedUsed: number;
  xanaxToBuy: number;
  estimatedCost: number;
  priceKnown: boolean;
  xanaxHappyBonus: number;
  projectedEnergy: number;
  overflowEnergy: number;
  feasible: boolean;
}
export function calculateEnergyPrep(currentEnergy: number, targetEnergy = 1000, energyPerXanax = 250, ownedXanax = 0, xanaxUnitPrice = 0): EnergyPrepPlan {
  const current = Number.isFinite(currentEnergy) ? Math.max(0, currentEnergy) : 0;
  const requestedTarget = Number.isFinite(targetEnergy) ? Math.max(0, targetEnergy) : 0;
  const target = Math.min(1000, requestedTarget);
  const gain = Number.isFinite(energyPerXanax) && energyPerXanax > 0 ? energyPerXanax : 250;
  const gap = Math.max(0, target - current);
  const count = Math.ceil(gap / gain);
  const rawProjected = current + count * gain;
  const xanaxOwnedUsed = Math.min(count, Math.max(0, Math.floor(Number.isFinite(ownedXanax) ? ownedXanax : 0)));
  const xanaxToBuy = Math.max(0, count - xanaxOwnedUsed);
  const priceKnown = xanaxToBuy === 0 || (Number.isFinite(xanaxUnitPrice) && xanaxUnitPrice > 0);
  const estimatedCost = priceKnown && xanaxToBuy > 0 ? xanaxToBuy * xanaxUnitPrice : 0;
  return {
    currentEnergy: current,
    targetEnergy: target,
    energyGap: gap,
    xanaxNeeded: count,
    xanaxOwnedUsed,
    xanaxToBuy,
    estimatedCost,
    priceKnown,
    xanaxHappyBonus: count * 75,
    projectedEnergy: current > 1000 ? current : Math.min(1000, rawProjected),
    overflowEnergy: Math.max(0, rawProjected - 1000),
    feasible: requestedTarget <= 1000
  };
}
