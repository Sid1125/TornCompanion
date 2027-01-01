import { describe, expect, it } from "vitest";
import { summarizeFinance } from "../api/finance";

describe("financial API adapter", () => {
  it("maps known wallet, bank and networth fields", () => {
    expect(summarizeFinance(
      { money: { wallet: 100, city_bank: { amount: 200 }, vault: 50, cayman_bank: 25, company: 75, points: 3 } },
      { networth: { total: 1000, stockmarket: 400 } }
    )).toMatchObject({ wallet: 100, cityBank: 200, vault: 50, caymanBank: 25, company: 75, points: 3, networthTotal: 1000, stockMarketValue: 400 });
  });
  it("extracts an active bank investment only when Torn returns its fields", () => {
    expect(summarizeFinance({money:{city_bank:{invested:100,amount:115,time_left:3600,rate:15}}},{})).toMatchObject({cityBank:115,cityBankInvested:100,cityBankTimeLeft:3600,cityBankRate:15,cityBankProjectedProfit:15});
  });
  it("does not guess missing values", () => {
    expect(summarizeFinance({}, {})).toMatchObject({ wallet: undefined, cityBank: undefined, cityBankInvested: undefined, cityBankTimeLeft: undefined, cityBankRate: undefined, cityBankProjectedProfit: undefined, networthTotal: undefined });
  });
});
