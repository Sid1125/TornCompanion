import { describe, expect, it } from "vitest";
import { buildDashboardSnapshot, formatDuration, remainingCooldownSeconds } from "../api/dashboard";

describe("dashboard response mapping", () => {
  it("maps the API v2 profile wrapper, bars and numeric cooldown seconds", () => {
    const snapshot = buildDashboardSnapshot(
      { profile: { name: "Example", level: 75, status: { description: "Okay" } } },
      { bars: {
        energy: { current: 125, maximum: 150, increment: 5, interval: 600 },
        nerve: { current: 30, maximum: 60 },
        happy: { current: 100, maximum: 100 },
        life: { current: 900, maximum: 1000 }
      } },
      { cooldowns: { drug: 3600, medical: 0, booster: 86400 } },
      123
    );
    expect(snapshot.player).toEqual({ name: "Example", level: 75, status: "Okay" });
    expect(snapshot.bars.energy).toEqual({ current: 125, maximum: 150, percent: 83 });
    expect(snapshot.bars.nerve?.percent).toBe(50);
    expect(snapshot.bars.happy?.percent).toBe(100);
    expect(snapshot.bars.life?.current).toBe(900);
    expect(snapshot.cooldowns.drug?.seconds).toBe(3600);
    expect(snapshot.cooldowns.medical?.seconds).toBe(0);
    expect(snapshot.cooldowns.booster?.seconds).toBe(86400);
    expect(snapshot.updatedAt).toBe(123);
  });
  it("supports unwrapped and legacy object-shaped values defensively", () => {
    const snapshot = buildDashboardSnapshot(
      { name: "Player", level: 75 },
      { energy: { current: 100, maximum: 150 } },
      { drug: { time: 12 }, medical: { remaining: 0 } }
    );
    expect(snapshot.player.name).toBe("Player");
    expect(snapshot.bars.energy?.percent).toBe(67);
    expect(snapshot.cooldowns.drug?.seconds).toBe(12);
    expect(snapshot.cooldowns.medical?.seconds).toBe(0);
  });
  it("ignores malformed or negative values", () => {
    const snapshot = buildDashboardSnapshot(
      { profile: { name: "Player", level: "75" } },
      { bars: { energy: { current: "100", maximum: 150 } } },
      { cooldowns: { booster: -1, drug: "12" } }
    );
    expect(snapshot.player.level).toBeUndefined();
    expect(snapshot.bars.energy).toBeUndefined();
    expect(snapshot.cooldowns.booster).toBeUndefined();
    expect(snapshot.cooldowns.drug).toBeUndefined();
  });
  it("ticks cooldowns down from the last refresh without going negative", () => {
    expect(remainingCooldownSeconds(3600, 100000, 130000)).toBe(3570);
    expect(remainingCooldownSeconds(10, 100000, 120000)).toBe(0);
    expect(remainingCooldownSeconds(10, 120000, 100000)).toBe(10);
  });
  it("formats cooldowns into compact readable durations", () => {
    expect(formatDuration(0)).toBe("0s");
    expect(formatDuration(125)).toBe("2m 5s");
    expect(formatDuration(3660)).toBe("1h 1m");
  });
});
