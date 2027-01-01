export interface MarketPriceSummary {
  averagePrice?: number;
  lowestListingPrice?: number;
  listingsCount?: number;
  cacheTimestamp?: number;
}
function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}
function positive(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;
}
/** Defensive adapter for Torn v2 market/{id}/itemmarket responses. */
export function summarizeMarketPrice(payload: unknown): MarketPriceSummary {
  const root = asRecord(payload);
  const itemmarket = asRecord(root?.itemmarket) ?? root;
  const listings = Array.isArray(itemmarket?.listings) ? itemmarket.listings : [];
  const prices = listings.map(row => positive(asRecord(row)?.price)).filter((n): n is number => n !== undefined);
  return {
    averagePrice: positive(itemmarket?.average_price),
    lowestListingPrice: prices.length ? Math.min(...prices) : undefined,
    listingsCount: positive(itemmarket?.listings_count) ?? positive(itemmarket?.total),
    cacheTimestamp: positive(itemmarket?.cache_timestamp)
  };
}
