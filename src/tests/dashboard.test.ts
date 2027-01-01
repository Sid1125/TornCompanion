import { describe, expect, it } from "vitest";
import { buildDashboardSnapshot, formatDuration } from "../api/dashboard";

describe("dashboard response mapping", () => {
  it("maps known bar fields without assuming missing values", () => {
    const snapshot = buildDashboardSnapshot(
      { name: "Example", level: 75, status: { description: "Okay" } },
      { energy: { current: 125, maximum: 150 }, nerve: { current: 30, maximum: 60 } },
      { drug: { time: 3600 }, medical: { time: 0 } },
      123
    );

    expect(snapshot.player).toEqual({ name: "Example", level: 75, status: "Okay" });
    expect(snapshot.bars.energy).toEqual({ current: 125, maximum: 150, percent: 83 });
    expect(snapshot.bars.nerve?.percent).toBe(50);
    expect(snapshot.bars.happy).toBeUndefined();
    expect(snapshot.cooldowns.drug?.seconds).toBe(3600);
    expect(snapshot.cooldowns.medical?.seconds).toBe(0);
    expect(snapshot.updatedAt).toBe(123);
  });

  it("supports wrapped response collections and ignores malformed numbers", () => {
    const snapshot = buildDashboardSnapshot(
      { name: "Player", level: "75" },
      { bars: { energy: { current: "100", maximum: 150 } } },
      { cooldowns: { booster: { time: -1 } } }
    );
    expect(snapshot.player.level).toBeUndefined();
    expect(snapshot.bars.energy).toBeUndefined();
    expect(snapshot.cooldowns.booster).toBeUndefined();
  });

  it("formats cooldowns into compact readable durations", () => {
    expect(formatDuration(0)).toBe("0s");
    expect(formatDuration(125)).toBe("2m 5s");
    expect(formatDuration(3660)).toBe("1h 1m");
  });
});
