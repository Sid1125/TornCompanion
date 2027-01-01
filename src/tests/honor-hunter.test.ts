import { describe, expect, it } from "vitest";
import { mergeHonorData, summarizeHonorCatalogue } from "../api/honor-hunter";

describe("honor hunter API adapters", () => {
  it("normalizes catalogue metadata and category progress", () => {
    const rows = summarizeHonorCatalogue({ honors: [{ id: 12, title: "Collector", description: "Collect items", type: { title: "Items" }, progress: { current: 4, maximum: 10 } }] });
    expect(rows[0]).toMatchObject({ id: 12, name: "Collector", category: "Items", progress: 4, requirement: 10, remaining: 6, unlocked: false });
  });
  it("marks achieved IDs from the user's honors response", () => {
    const rows = mergeHonorData({ honors: [{ id: 1, title: "One" }, { id: 2, title: "Two" }] }, { honors: [{ id: 2, timestamp: 1700000000 }] });
    expect(rows.find(x => x.id === 1)?.unlocked).toBe(false);
    expect(rows.find(x => x.id === 2)?.unlocked).toBe(true);
  });
  it("does not invent a catalogue when the server response is unrecognized", () => {
    expect(summarizeHonorCatalogue({ unexpected: [] })).toEqual([]);
  });
});
