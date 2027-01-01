import { describe, expect, it } from "vitest";
import { summarizeFinance } from "../api/finance";

describe("financial API adapter", () => {
  it("maps known wallet, bank and networth fields", () => {
    expect(summarizeFinance(
      { money: { wallet: 100, city_bank: { amount: 200 }, vault: 50, cayman_bank: 25, company: 75, points: 3 } },
      { networth: { total: 1000, stockmarket: 400 } }
    )).toEqual({ wallet: 100, bank: undefined, cityBank: 200, vault: 50, caymanBank: 25, company: 75, points: 3, networthTotal: 1000, stockMarketValue: 400 });
  });
  it("does not guess missing values", () => {
    expect(summarizeFinance({}, {})).toEqual({});
  });
});
