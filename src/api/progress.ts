export interface GoalProgress {
  current: number;
  target: number;
  remaining: number;
  percent: number;
  complete: boolean;
}
export function calculateGoalProgress(current: number, target: number): GoalProgress {
  const safeCurrent = Number.isFinite(current) ? Math.max(0, current) : 0;
  const safeTarget = Number.isFinite(target) ? Math.max(0, target) : 0;
  return {
    current: safeCurrent,
    target: safeTarget,
    remaining: Math.max(0, safeTarget - safeCurrent),
    percent: safeTarget === 0 ? 0 : Math.min(100, Math.round(safeCurrent / safeTarget * 100)),
    complete: safeTarget > 0 && safeCurrent >= safeTarget
  };
}
export function calculateStatDelta(previous: Record<string, number>, current: Record<string, number>): Record<string, number> {
  const keys = Object.keys(previous).filter(key => Number.isFinite(previous[key]) && Number.isFinite(current[key]));
  return Object.fromEntries(keys.map(key => [key, current[key] - previous[key]]));
}
