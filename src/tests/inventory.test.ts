import { describe, expect, it } from "vitest";
import { buildInventoryRequestUrl, summarizeInventory } from "../api/inventory";

describe("inventory API request", () => {
  it("uses the documented v1 user inventory selection and category parameter", () => {
    const url = new URL(buildInventoryRequestUrl("Candy", "abcdefghijklmnop"));
    expect(url.origin).toBe("https://api.torn.com");
    expect(url.pathname).toBe("/user/");
    expect(url.searchParams.get("selections")).toBe("inventory");
    expect(url.searchParams.get("cat")).toBe("Candy");
    expect(url.searchParams.get("key")).toBe("abcdefghijklmnop");
  });
  it("rejects blank categories and malformed API keys", () => {
    expect(() => buildInventoryRequestUrl(" ", "abcdefghijklmnop")).toThrow();
    expect(() => buildInventoryRequestUrl("Candy", "short")).toThrow();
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
  it("supports a data array and ignores malformed rows", () => {
    expect(summarizeInventory({ data: [{ name: "Item", quantity: 1 }, null, { id: 2 }] }))
      .toEqual([{ id: undefined, name: "Item", quantity: 1, category: undefined }]);
  });
  it("returns an empty summary for unknown schemas instead of guessing", () => {
    expect(summarizeInventory({ unexpected: [{ title: "Mystery" }] })).toEqual([]);
  });
});
