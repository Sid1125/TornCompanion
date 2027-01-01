import { describe, expect, it } from "vitest";
import { summarizeItemCatalogue } from "../api/item-catalogue";

describe("Torn item catalogue adapter", () => {
  it("maps item rows and category metadata", () => {
    expect(summarizeItemCatalogue({ items: [
      { id: 1, name: "Lollipop", type: "Candy" },
      { ID: 2, name: "Xanax", category: "Drug" }
    ] })).toEqual([
      { id: 1, name: "Lollipop", category: "Candy" },
      { id: 2, name: "Xanax", category: "Drug" }
    ]);
  });
  it("supports object maps keyed by item ID", () => {
    expect(summarizeItemCatalogue({ items: { "10": { name: "Erotic DVD" } } }))
      .toEqual([{ id: 10, name: "Erotic DVD", category: undefined }]);
  });
  it("does not invent IDs or names", () => {
    expect(summarizeItemCatalogue({ items: [{ name: "Unknown" }, { id: 3 }] })).toEqual([]);
  });
});
