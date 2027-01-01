import { describe, expect, it } from "vitest";
import { summarizeTraining, trainingStatsRecord } from "../api/training";

describe("training API adapter", () => {
  it("maps the documented battlestats wrapper and gym summary", () => {
    const result = summarizeTraining(
      { battlestats: { strength: 100, defense: 200, speed: 300, dexterity: 400, total: 1000 } },
      { gym: { name: "Example Gym", dots: 7 } }
    );
    expect(result).toEqual({ strength: 100, defense: 200, speed: 300, dexterity: 400, total: 1000, gymName: "Example Gym", gymDots: 7 });
    expect(trainingStatsRecord(result).total).toBe(1000);
  });
  it("leaves missing values unavailable", () => {
    expect(summarizeTraining({}, {})).toEqual({});
  });
});
