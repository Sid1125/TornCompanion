export const API_SELECTION_CACHE_TTL_MS = {
  "user/basic": 5 * 60_000,
  "user/bars": 30_000,
  "user/cooldowns": 30_000
} as const;

export function isFreshCache(updatedAt: number, ttlMs: number, now = Date.now()): boolean {
  return Number.isFinite(updatedAt) && Number.isFinite(ttlMs) && ttlMs > 0 &&
    now >= updatedAt && now - updatedAt < ttlMs;
}

export interface BarRegeneration {
  current: number;
  maximum: number;
  increment: number;
  interval: number;
  tickTime?: number;
  fullTime?: number;
}

/** Estimate time to full only when Torn supplies all regeneration fields. */
export function secondsUntilBarFull(bar: BarRegeneration): number | undefined {
  const values = [bar.current, bar.maximum, bar.increment, bar.interval];
  if (!values.every(Number.isFinite) || bar.maximum <= 0 || bar.increment <= 0 || bar.interval <= 0) return undefined;
  if (bar.current >= bar.maximum) return 0;
  const ticks = Math.ceil((bar.maximum - bar.current) / bar.increment);
  if (typeof bar.fullTime === "number" && Number.isFinite(bar.fullTime) && bar.fullTime > 0 && bar.fullTime <= ticks * bar.interval) return bar.fullTime;
  return (ticks - 1) * bar.interval + (typeof bar.tickTime === "number" && bar.tickTime >= 0 && bar.tickTime <= bar.interval ? bar.tickTime : bar.interval);
}

/** Schedule a nudge five minutes before a bar fills, or immediately if already full. */
export function barReminderDelaySeconds(bar: BarRegeneration): number | undefined {
  const fullIn = secondsUntilBarFull(bar);
  return fullIn === undefined ? undefined : Math.max(0, fullIn - 300);
}
