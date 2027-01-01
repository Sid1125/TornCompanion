export type DataSource = "torn-api" | "manual" | "local-calculation";
export type Freshness = "fresh" | "stale" | "unknown";

export interface DataRecord<T> {
  value: T;
  source: DataSource;
  updatedAt: number;
  freshness: Freshness;
}

export interface JumpPreset {
  id: string;
  name: string;
  targetEnergy: number;
  happinessMethod: "chocolate" | "dvd" | "custom";
  items: Array<{ itemId: number; quantity: number }>;
  useEcstasy: boolean;
  useRefill: boolean;
  jobPointBudget: number;
  createdAt: number;
  updatedAt: number;
}

export type JumpStage = "draft" | "preparing" | "waiting" | "ready" | "boosting" | "training" | "completed" | "cancelled";

export interface JumpPlan {
  id: string;
  presetId: string;
  stage: JumpStage;
  createdAt: number;
  updatedAt: number;
  completedSteps: string[];
  notes?: string;
}