export interface MarketPriceSummary {
  averagePrice?: number;
  lowestListingPrice?: number;
  lowestListingQuantity?: number;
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
  const validListings = listings.map(asRecord).filter((row): row is Record<string, unknown> => !!row && positive(row.price) !== undefined);
  const lowestListing = validListings.reduce<Record<string, unknown> | undefined>((best, row) => !best || (positive(row.price) ?? Infinity) < (positive(best.price) ?? Infinity) ? row : best, undefined);
  const prices = validListings.map(row => positive(row.price)).filter((n): n is number => n !== undefined);
  return {
    averagePrice: positive(asRecord(itemmarket?.item)?.average_price) ?? positive(itemmarket?.average_price),
    lowestListingPrice: prices.length ? Math.min(...prices) : undefined,
    lowestListingQuantity: lowestListing ? validListings.filter(row => row.price === lowestListing.price).reduce((n,row)=>n+(positive(row.amount)??positive(row.quantity)??0),0) : undefined,
    listingsCount: positive(itemmarket?.listings_count) ?? positive(itemmarket?.total),
    cacheTimestamp: positive(itemmarket?.cache_timestamp)
  };
}
