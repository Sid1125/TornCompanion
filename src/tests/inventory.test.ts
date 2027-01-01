import { describe, expect, it } from "vitest";
import { hasInventoryRowsSchema, summarizeInventory } from "../api/inventory";
import { buildUserInventoryUrl } from "../api/torn-endpoints";

describe("inventory API request", () => {
  it("uses the documented v1 user inventory selection and category parameter", () => {
    const url = new URL(buildUserInventoryUrl("abcdefghijklmnop", "Candy"));
    expect(url.origin).toBe("https://api.torn.com");
    expect(url.pathname).toBe("/user/");
    expect(url.searchParams.get("selections")).toBe("inventory");
    expect(url.searchParams.get("cat")).toBe("Candy");
    expect(url.searchParams.get("key")).toBe("abcdefghijklmnop");
  });
  it("uses the All category for a complete inventory snapshot", () => {
    const url = new URL(buildUserInventoryUrl("abcdefghijklmnop", "All"));
    expect(url.pathname).toBe("/user/");
    expect(url.searchParams.get("selections")).toBe("inventory");
    expect(url.searchParams.get("cat")).toBe("All");
  });
});

describe("inventory schema recognition", () => {
  it("recognises a valid empty inventory separately from an unknown response", () => {
    expect(hasInventoryRowsSchema({ inventory: [] })).toBe(true);
    expect(hasInventoryRowsSchema({ unexpected: [] })).toBe(false);
    expect(hasInventoryRowsSchema({ inventory: [{ id: 1, name: "Item" }] })).toBe(false);
  });
});
describe("inventory response adapter", () => {
  it("maps common API item fields without assuming missing quantities", () => {
    expect(summarizeInventory({ inventory: [
      { ID: 123, name: "Chocolate Bar", quantity: 4, category: "Candy" },
      { id: 456, name: "Candy Cane", qty: 2 },
      { name: "Unknown quantity" }
    ] })).toEqual([
      { id: 123, name: "Chocolate Bar", quantity: 4, category: "Candy" },
      { id: 456, name: "Candy Cane", quantity: 2, category: undefined },
      { id: undefined, name: "Unknown quantity", quantity: undefined, category: undefined }
    ]);
  });
  it("supports item_id, amount and type fields and excludes equipped rows", () => {
    expect(summarizeInventory({ inventory: [
      { item_id: 321, name: "Candy Item", amount: 7, type: "Candy" },
      { id: 654, name: "Equipped Item", quantity: 1, equipped: true },
      { id: 655, name: "Faction Item", amount: 5, faction_owned: true }
    ] })).toEqual([
      { id: 321, name: "Candy Item", quantity: 7, category: "Candy" }
    ]);
  });
  it("supports inventory rows keyed by item ID", () => {
    expect(summarizeInventory({ inventory: { "12": { name: "Lollipop", amount: 3 } } }))
      .toEqual([{ id: 12, name: "Lollipop", quantity: 3, category: undefined }]);
    expect(hasInventoryRowsSchema({ inventory: { "12": { name: "Lollipop", amount: 3 } } })).toBe(true);
  });
  it("supports a data array and ignores malformed rows", () => {
    expect(summarizeInventory({ data: [{ name: "Item", quantity: 1 }, null, { id: 2 }] }))
      .toEqual([{ id: undefined, name: "Item", quantity: 1, category: undefined }]);
  });
  it("returns an empty summary for unknown schemas instead of guessing", () => {
    expect(summarizeInventory({ unexpected: [{ title: "Mystery" }] })).toEqual([]);
  });
});
