import { describe, expect, it } from "vitest";
import { summarizeStockPortfolio } from "../api/stocks";

describe("stock portfolio adapter", () => {
  it("joins user holdings to public stock prices by ID", () => {
    expect(summarizeStockPortfolio(
      { stocks: [{ id: 7, shares: 10 }, { id: 8, shares: 2 }] },
      { stocks: [{ id: 7, name: "Example Corp", market: { price: 120 } }, { id: 8, name: "Second", current_price: 50 }] }
    )).toEqual([
      { id: 7, name: "Example Corp", shares: 10, price: 120, marketValue: 1200 },
      { id: 8, name: "Second", shares: 2, price: 50, marketValue: 100 }
    ]);
  });
  it("does not invent a price when the catalogue omits one", () => {
    expect(summarizeStockPortfolio({ stocks: [{ id: 3, shares: 5 }] }, { stocks: [] })).toEqual([
      { id: 3, name: "Stock #3", shares: 5, price: undefined, marketValue: undefined }
    ]);
  });
});
