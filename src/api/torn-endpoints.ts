export const TORN_API_V2 = "https://api.torn.com/v2";

export function buildUserInventoryUrl(apiKey: string, category?: string): string {
  const url = new URL(`${TORN_API_V2}/user/inventory`);
  url.searchParams.set("key", apiKey);
  if (category?.trim()) url.searchParams.set("cat", category.trim());
  return url.toString();
}

export function buildItemMarketUrl(itemId: number, apiKey: string): string {
  if (!Number.isSafeInteger(itemId) || itemId <= 0) throw new Error("Item ID must be a positive integer.");
  const url = new URL(`${TORN_API_V2}/market/${itemId}/itemmarket`);
  if (apiKey.trim()) url.searchParams.set("key", apiKey);
  return url.toString();
}

const USER_SELECTIONS = new Set([
  "gym", "battlestats", "jobpoints", "money", "networth", "stocks", "refills", "personalstats"
]);

export function buildUserSelectionUrl(selection: string, apiKey: string): string {
  if (!USER_SELECTIONS.has(selection)) throw new Error("Unsupported user selection.");
  const url = new URL(`${TORN_API_V2}/user/${selection}`);
  url.searchParams.set("key", apiKey);
  return url.toString();
}
