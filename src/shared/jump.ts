import type { JumpPlan, JumpStage } from "./types";

export const JUMP_STEPS = [
  "check-resources",
  "prepare-energy",
  "prepare-happiness",
  "review-risk",
  "train-manually",
  "review-results"
] as const;

export type JumpStep = typeof JUMP_STEPS[number];

export function toggleJumpStep(completed: string[], step: JumpStep, checked: boolean): string[] {
  const next = new Set(completed);
  if (checked) next.add(step);
  else next.delete(step);
  return JUMP_STEPS.filter(item => next.has(item));
}

export function getJumpProgress(completed: string[]): number {
  if (JUMP_STEPS.length === 0) return 0;
  const valid = new Set(JUMP_STEPS);
  const count = new Set(completed.filter(item => valid.has(item as JumpStep))).size;
  return Math.round((count / JUMP_STEPS.length) * 100);
}

const ALLOWED_TRANSITIONS: Record<JumpStage, JumpStage[]> = {
  draft: ["preparing", "cancelled"],
  preparing: ["waiting", "ready", "cancelled"],
  waiting: ["ready", "preparing", "cancelled"],
  ready: ["boosting", "cancelled"],
  boosting: ["training", "cancelled"],
  training: ["completed", "cancelled"],
  completed: [],
  cancelled: []
};

export function transitionJump(plan: JumpPlan, nextStage: JumpStage, now = Date.now()): JumpPlan {
  if (!ALLOWED_TRANSITIONS[plan.stage].includes(nextStage)) {
    throw new Error(`Invalid jump transition: ${plan.stage} -> ${nextStage}`);
  }
  return { ...plan, stage: nextStage, updatedAt: now };
}
