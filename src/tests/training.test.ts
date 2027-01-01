import { describe, expect, it } from "vitest";
import { summarizeTraining, trainingStatsRecord } from "../api/training";

describe("training API adapter", () => {
  it("maps the documented battlestats wrapper and gym summary", () => {
    const result = summarizeTraining(
      { battlestats: { strength: { value: 100, modifier: 1 }, defense: { value: 200, modifier: 1 }, speed: { value: 300, modifier: 1 }, dexterity: { value: 400, modifier: 1 }, total: 1000 } },
      { gym: { name: "Example Gym", dots: 7 } }
    );
    expect(result).toEqual({ strength: 100, defense: 200, speed: 300, dexterity: 400, total: 1000, gymName: "Example Gym", gymDots: 7 });
    expect(trainingStatsRecord(result).total).toBe(1000);
  });
  it("leaves missing values unavailable", () => {
    expect(summarizeTraining({}, {})).toEqual({});
  });
});
