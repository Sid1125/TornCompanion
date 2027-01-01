export interface HonorEntry {
  id: number;
  kind?: "honor"|"medal";
  name: string;
  description?: string;
  category?: string;
  unlocked: boolean;
  achievedAt?: number;
  progress?: number;
  requirement?: number;
  remaining?: number;
  progressLabel?: string;
}
type Rec = Record<string, unknown>;
function rec(value: unknown): Rec | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Rec : undefined;
}
function num(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}
function str(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}
function list(payload: unknown): unknown[] {
  if (Array.isArray(payload)) return payload;
  const root = rec(payload);
  if (!root) return [];
  for (const key of ["honors", "medals", "data", "items", "results"]) {
    if (Array.isArray(root[key])) return root[key] as unknown[];
    const nested = rec(root[key]);
    if (nested && Array.isArray(nested.honors)) return nested.honors;
  }
  return [];
}
function categoryOf(row: Rec): string | undefined {
  const type = rec(row.type);
  return str(type?.title) ?? str(type?.name) ?? str(row.category) ?? str(row.type);
}
export function summarizeHonorCatalogue(payload: unknown): HonorEntry[] {
  return list(payload).flatMap(raw => {
    const row = rec(raw); if (!row) return [];
    const id = num(row.id); if (id === undefined) return [];
    const progressObj = rec(row.progress);
    const current = num(progressObj?.current) ?? num(row.current) ?? num(row.progress);
    const target = num(progressObj?.maximum) ?? num(progressObj?.target) ?? num(progressObj?.required) ?? num(row.requirement) ?? num(row.required);
    const achievedAt = num(row.timestamp) ?? num(row.achieved_at);
    const unlocked = row.is_unlocked === true || row.achieved === true || row.unlocked === true || achievedAt !== undefined || row.status === "achieved";
    return [{
      id, name: str(row.name) ?? str(row.title) ?? ("Honor #" + id),
      description: str(row.description), category: categoryOf(row), unlocked, achievedAt,
      progress: current, requirement: target,
      remaining: current !== undefined && target !== undefined ? Math.max(0, target-current) : undefined,
      progressLabel: current !== undefined && target !== undefined ? current.toLocaleString() + " / " + target.toLocaleString() : undefined
    }];
  });
}
export function mergeHonorData(catalogue: unknown, unlocked: unknown): HonorEntry[] {
  const catalog = summarizeHonorCatalogue(catalogue);
  const earned = new Map(summarizeHonorCatalogue(unlocked).filter(item=>item.unlocked).map(item => [item.id,item]));
  if (!catalog.length) return [...earned.values()];
  return catalog.map(item => {
    const match = earned.get(item.id);
    return match ? {...item,unlocked:true,achievedAt:match.achievedAt??item.achievedAt} : item;
  });
}
