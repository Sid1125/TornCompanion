export type ApiSection<T = unknown> =
  | { ok: true; data: T }
  | { ok: false; error: string };
export interface BarMetric { current: number; maximum: number; percent: number; increment?: number; interval?: number; tickTime?: number; fullTime?: number; }
export interface CooldownMetric { seconds: number; }
export interface DashboardSnapshot {
  player: { name?: string; level?: number; status?: string };
  bars: { energy?: BarMetric; nerve?: BarMetric; happy?: BarMetric; life?: BarMetric };
  cooldowns: { drug?: CooldownMetric; medical?: CooldownMetric; booster?: CooldownMetric };
  updatedAt: number;
}
type JsonRecord = Record<string, unknown>;
function record(value: unknown): JsonRecord | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as JsonRecord : undefined;
}
function finiteNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}
function metric(source: unknown, key: string): BarMetric | undefined {
  const root = record(source);
  const collection = record(root?.bars) ?? root;
  const item = record(collection?.[key]);
  if (!item) return undefined;
  const current = finiteNumber(item.current);
  const maximum = finiteNumber(item.maximum);
  if (current === undefined || current < 0 || maximum === undefined || maximum <= 0) return undefined;
  const increment = finiteNumber(item.increment);
  const interval = finiteNumber(item.interval);
  return {
    current, maximum,
    percent: Math.max(0, Math.min(100, Math.round((current / maximum) * 100))),
    ...(increment !== undefined && increment > 0 ? { increment } : {}),
    ...(interval !== undefined && interval > 0 ? { interval } : {}),
    ...(finiteNumber(item.tick_time) !== undefined ? { tickTime: finiteNumber(item.tick_time) } : {}),
    ...(finiteNumber(item.full_time) !== undefined ? { fullTime: finiteNumber(item.full_time) } : {})
  };
}
function cooldown(source: unknown, key: string): CooldownMetric | undefined {
  const root = record(source);
  const collection = record(root?.cooldowns) ?? root;
  const raw = collection?.[key];
  const item = record(raw);
  // Torn API v2 cooldown values are numeric seconds remaining.
  const seconds = finiteNumber(raw) ?? finiteNumber(item?.time) ?? finiteNumber(item?.remaining);
  if (seconds === undefined || seconds < 0) return undefined;
  return { seconds };
}
function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}
export function buildDashboardSnapshot(basic: unknown, bars: unknown, cooldowns: unknown, updatedAt = Date.now()): DashboardSnapshot {
  const basicRoot = record(basic);
  const player = record(basicRoot?.profile) ?? basicRoot;
  const status = record(player?.status);
  return {
    player: {
      name: text(player?.name),
      level: finiteNumber(player?.level),
      status: text(status?.description) ?? text(status?.state)
    },
    bars: {
      energy: metric(bars, "energy"), nerve: metric(bars, "nerve"),
      happy: metric(bars, "happy"), life: metric(bars, "life")
    },
    cooldowns: {
      drug: cooldown(cooldowns, "drug"), medical: cooldown(cooldowns, "medical"),
      booster: cooldown(cooldowns, "booster")
    },
    updatedAt
  };
}
export function formatDuration(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainder = seconds % 60;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${remainder}s`;
  return `${remainder}s`;
}

/** Subtract elapsed wall-clock time from a cooldown snapshot. */
export function remainingCooldownSeconds(seconds: number, updatedAt: number, now = Date.now()): number {
  const safeSeconds = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
  const elapsed = Number.isFinite(updatedAt) ? Math.max(0, Math.floor((now - updatedAt) / 1000)) : 0;
  return Math.max(0, safeSeconds - elapsed);
}
