export interface EnergyPrepPlan {
  currentEnergy: number;
  targetEnergy: number;
  energyGap: number;
  xanaxNeeded: number;
  projectedEnergy: number;
  overflowEnergy: number;
  feasible: boolean;
}
export function calculateEnergyPrep(currentEnergy: number, targetEnergy = 1000, energyPerXanax = 250): EnergyPrepPlan {
  const current = Number.isFinite(currentEnergy) ? Math.max(0, currentEnergy) : 0;
  const target = Math.min(1000, Number.isFinite(targetEnergy) ? Math.max(0, targetEnergy) : 0);
  const gain = Number.isFinite(energyPerXanax) && energyPerXanax > 0 ? energyPerXanax : 250;
  const gap = Math.max(0, target - current);
  const count = Math.ceil(gap / gain);
  const rawProjected = current + count * gain;
  return {
    currentEnergy: current,
    targetEnergy: target,
    energyGap: gap,
    xanaxNeeded: count,
    projectedEnergy: Math.min(1000, rawProjected),
    overflowEnergy: Math.max(0, rawProjected - 1000),
    feasible: current <= 1000 && target <= 1000
  };
}
