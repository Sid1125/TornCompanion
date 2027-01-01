export type ApiSection<T = unknown> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export interface BarMetric {
  current: number;
  maximum: number;
  percent: number;
}

export interface CooldownMetric {
  seconds: number;
}

export interface DashboardSnapshot {
  player: { name?: string; level?: number; status?: string };
  bars: {
    energy?: BarMetric;
    nerve?: BarMetric;
    happy?: BarMetric;
    life?: BarMetric;
  };
  cooldowns: {
    drug?: CooldownMetric;
    medical?: CooldownMetric;
    booster?: CooldownMetric;
  };
  updatedAt: number;
}

type JsonRecord = Record<string, unknown>;

function record(value: unknown): JsonRecord | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as JsonRecord
    : undefined;
}

function nestedRecord(source: unknown, key: string): JsonRecord | undefined {
  return record(record(source)?.[key]);
}

function finiteNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function metric(source: unknown, key: string): BarMetric | undefined {
  const root = record(source);
  const bars = root?.bars ?? source;
  const item = nestedRecord(bars, key);
  if (!item) return undefined;

  const current = finiteNumber(item.current);
  const maximum = finiteNumber(item.maximum);
  if (current === undefined || maximum === undefined || maximum <= 0) return undefined;

  return {
    current,
    maximum,
    percent: Math.max(0, Math.min(100, Math.round((current / maximum) * 100)))
  };
}

function cooldown(source: unknown, key: string): CooldownMetric | undefined {
  const root = record(source);
  const collection = root?.cooldowns ?? source;
  const item = nestedRecord(collection, key);
  if (!item) return undefined;

  const seconds = finiteNumber(item.time) ?? finiteNumber(item.remaining);
  if (seconds === undefined || seconds < 0) return undefined;
  return { seconds };
}

function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

export function buildDashboardSnapshot(
  basic: unknown,
  bars: unknown,
  cooldowns: unknown,
  updatedAt = Date.now()
): DashboardSnapshot {
  const player = record(basic);
  const status = nestedRecord(basic, "status");

  return {
    player: {
      name: text(player?.name),
      level: finiteNumber(player?.level),
      status: text(status?.description) ?? text(status?.state)
    },
    bars: {
      energy: metric(bars, "energy"),
      nerve: metric(bars, "nerve"),
      happy: metric(bars, "happy"),
      life: metric(bars, "life")
    },
    cooldowns: {
      drug: cooldown(cooldowns, "drug"),
      medical: cooldown(cooldowns, "medical"),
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
