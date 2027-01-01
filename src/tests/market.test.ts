import { describe, expect, it } from "vitest";
import { summarizeMarketPrice } from "../api/market";

describe("market price adapter", () => {
  it("extracts average and lowest current listing price", () => {
    expect(summarizeMarketPrice({ itemmarket: {
      average_price: 1200, listings_count: 2, cache_timestamp: 100,
      listings: [{ price: 1400, amount: 3 }, { price: 900, amount: 5 }]
    } })).toEqual({ averagePrice: 1200, lowestListingPrice: 900, lowestListingQuantity: 5, listingsCount: 2, cacheTimestamp: 100 });
  });
  it("does not fabricate missing market values", () => {
    expect(summarizeMarketPrice({ itemmarket: { listings: [{ price: "900" }] } }))
      .toEqual({ averagePrice: undefined, lowestListingPrice: undefined, lowestListingQuantity: undefined, listingsCount: undefined, cacheTimestamp: undefined });
  });
});
