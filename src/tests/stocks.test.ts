import { describe, expect, it } from "vitest";
import { summarizeSymStock } from "../api/stocks";

describe("SYM stock benefit progress", () => {
  const market = { stocks: [{
    id: 42, name: "Symbiotic Ltd.", acronym: "SYM",
    market: { price: 600 },
    bonus: { requirement: 500000, description: "Drug Pack", frequency: 7 }
  }] };
  it("calculates the second benefit block as an additional doubled increment", () => {
    const result = summarizeSymStock({ stocks: [{ id: 42, shares: 500000 }] }, market)!;
    expect(result.blocksOwned).toBe(1);
    expect(result.nextBlockShares).toBe(1000000);
    expect(result.nextTargetShares).toBe(1500000);
    expect(result.sharesRemaining).toBe(1000000);
    expect(result.estimatedNextBlockCost).toBe(600000000);
  });
  it("calculates first and third increments correctly", () => {
    const first = summarizeSymStock({ stocks: [] }, market)!;
    expect(first.nextBlockShares).toBe(500000);
    const third = summarizeSymStock({ stocks: [{ id: 42, shares: 1500000 }] }, market)!;
    expect(third.blocksOwned).toBe(2);
    expect(third.nextBlockShares).toBe(2000000);
    expect(third.nextTargetShares).toBe(3500000);
  });
  it("supports keyed stock objects", () => {
    const result = summarizeSymStock(
      { stocks: { "42": { shares: 500000 } } },
      { stocks: { "42": { name: "Symbiotic Ltd.", acronym: "SYM", market: { price: 300 }, benefit: { requirement: 500000 } } } }
    )!;
    expect(result.blocksOwned).toBe(1);
    expect(result.estimatedNextBlockCost).toBe(300000000);
  });
  it("rejects unknown user or market stock schemas instead of assuming zero shares", () => {
    expect(summarizeSymStock({}, market)).toBeUndefined();
    expect(summarizeSymStock({ stocks: [] }, {})).toBeUndefined();
  });
  it("does not invent market price when missing", () => {
    const result = summarizeSymStock({ stocks: [{ id: 42, shares: 100000 }] }, { stocks: [{ id: 42, name: "Symbiotic Ltd.", bonus: { requirement: 500000 } }] })!;
    expect(result.currentSharePrice).toBeUndefined();
    expect(result.estimatedNextBlockCost).toBeUndefined();
  });
});
