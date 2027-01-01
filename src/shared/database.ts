import { openDB } from "idb";

export interface JumpHistoryRecord {
  id: string;
  createdAt: number;
  presetName: string;
  energyBefore: number;
  energyAfter?: number;
  happyBefore: number;
  targetHappy: number;
  projectedHappy: number;
  estimatedSpend?: number;
  evidence?: "gym-log";
  verifiedGymEnergy?: number;
  notes: string;
}
export interface SymGoalRecord {
  id: "sym-ii-benefit";
  label: string;
  current: number;
  target: number;
  updatedAt: number;
  notes: string;
}
export interface TrainingSnapshot {
  id: string;
  capturedAt: number;
  source: "torn-api";
  stats: Record<string, number>;
  gymName?: string;
  gymDots?: number;
}
export interface FinanceSnapshot {
  id: string;
  capturedAt: number;
  source: "torn-api";
  money: unknown;
  walletAt?:number;
  networth: unknown;
  stocks: unknown;
  travel?: unknown;
  travelInventory?: unknown;
  bankRates?: unknown;
  stockCatalogue?: unknown;
}
const DB_NAME = "torn-companion";
const DB_VERSION = 1;
// Legacy store, opened only during an explicit import.
let dbPromise: ReturnType<typeof openDB> | undefined;
const getLegacyDB = () => dbPromise ??= openDB(DB_NAME, DB_VERSION, {
  upgrade(db) {
    if (!db.objectStoreNames.contains("jumpHistory")) db.createObjectStore("jumpHistory", { keyPath: "id" });
    if (!db.objectStoreNames.contains("symGoals")) db.createObjectStore("symGoals", { keyPath: "id" });
    if (!db.objectStoreNames.contains("trainingSnapshots")) db.createObjectStore("trainingSnapshots", { keyPath: "id" });
    if (!db.objectStoreNames.contains("financeSnapshots")) db.createObjectStore("financeSnapshots", { keyPath: "id" });
  }
});
export async function saveJumpHistory(record: JumpHistoryRecord): Promise<void> {
  const db = await getLegacyDB();
  await db.put("jumpHistory", record);
}
export async function listJumpHistory(): Promise<JumpHistoryRecord[]> {
  const db = await getLegacyDB();
  return (await db.getAll("jumpHistory")).sort((a, b) => b.createdAt - a.createdAt);
}
export async function saveSymGoal(goal: SymGoalRecord): Promise<void> {
  const db = await getLegacyDB();
  await db.put("symGoals", goal);
}
export async function getSymGoal(): Promise<SymGoalRecord | undefined> {
  const db = await getLegacyDB();
  return db.get("symGoals", "sym-ii-benefit");
}
export async function saveTrainingSnapshot(snapshot: TrainingSnapshot): Promise<void> {
  const db = await getLegacyDB();
  await db.put("trainingSnapshots", snapshot);
}
export async function listTrainingSnapshots(): Promise<TrainingSnapshot[]> {
  const db = await getLegacyDB();
  return (await db.getAll("trainingSnapshots")).sort((a, b) => b.capturedAt - a.capturedAt);
}
export async function saveFinanceSnapshot(snapshot: FinanceSnapshot): Promise<void> {
  const db = await getLegacyDB();
  await db.put("financeSnapshots", snapshot);
}
export async function listFinanceSnapshots(): Promise<FinanceSnapshot[]> {
  const db = await getLegacyDB();
  return (await db.getAll("financeSnapshots")).sort((a, b) => b.capturedAt - a.capturedAt);
}

export async function clearLocalRecords(): Promise<void> {
  const db = await getLegacyDB();
  const tx = db.transaction(["jumpHistory", "symGoals", "trainingSnapshots", "financeSnapshots"], "readwrite");
  await Promise.all([
    tx.objectStore("jumpHistory").clear(),
    tx.objectStore("symGoals").clear(),
    tx.objectStore("trainingSnapshots").clear(),
    tx.objectStore("financeSnapshots").clear(),
    tx.done
  ]);
}
