function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}
function numeric(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}
export interface TrainingSummary {
  strength?: number;
  defense?: number;
  speed?: number;
  dexterity?: number;
  total?: number;
  gymName?: string;
  gymDots?: number;
}
export function summarizeTraining(battlestats: unknown, gym: unknown): TrainingSummary {
  const statsRoot = asRecord(battlestats);
  const stats = asRecord(statsRoot?.battlestats) ?? statsRoot;
  const gymRoot = asRecord(gym);
  const gymData = asRecord(gymRoot?.gym) ?? gymRoot;
  return {
    strength: numeric(stats?.strength),
    defense: numeric(stats?.defense),
    speed: numeric(stats?.speed),
    dexterity: numeric(stats?.dexterity),
    total: numeric(stats?.total),
    gymName: typeof gymData?.name === "string" ? gymData.name : undefined,
    gymDots: numeric(gymData?.dots)
  };
}
export function trainingStatsRecord(summary: TrainingSummary): Record<string, number> {
  return Object.fromEntries(["strength", "defense", "speed", "dexterity", "total"]
    .flatMap(key => typeof summary[key as keyof TrainingSummary] === "number" ? [[key, summary[key as keyof TrainingSummary] as number]] : []));
}
