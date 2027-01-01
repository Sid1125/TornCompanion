export const TORN_API_V2 = "https://api.torn.com/v2";

export const USER_INVENTORY_CATEGORIES = [
  "All", "Alcohol", "Artifact", "Booster", "Candy", "Car", "Clothing",
  "Collectible", "Defensive", "Drug", "Energy Drink", "Enhancer", "Flower",
  "Jewelry", "Material", "Medical", "Melee", "Other", "Plushie", "Primary",
  "Secondary", "Special", "Supply Pack", "Temporary", "Tool"
] as const;

export function buildUserInventoryUrl(apiKey: string, category: string, offset = 0, limit = 100): string {
  const normalized = category.trim();
  if (!USER_INVENTORY_CATEGORIES.some(value => value.toLowerCase() === normalized.toLowerCase())) {
    throw new Error("Choose a valid Torn inventory category.");
  }
  // The official API v2 Playground documents user/inventory with cat,
  // offset and limit query parameters (cached per category).
  const url = new URL(`${TORN_API_V2}/user/inventory`);
  url.searchParams.set("key", apiKey);
  url.searchParams.set("cat", normalized);
  url.searchParams.set("offset", String(Math.max(0, Math.floor(offset))));
  url.searchParams.set("limit", String(Math.min(250, Math.max(1, Math.floor(limit)))));
  return url.toString();
}

export function buildItemMarketUrl(itemId: number, apiKey: string): string {
  if (!Number.isSafeInteger(itemId) || itemId <= 0) throw new Error("Item ID must be a positive integer.");
  if (!/^[a-zA-Z0-9]{16}$/.test(apiKey)) throw new Error("A valid Torn API key is required for market quotes.");
  const url = new URL(`${TORN_API_V2}/market/${itemId}/itemmarket`);
  url.searchParams.set("key", apiKey);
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

export function buildTornSelectionUrl(selection: string, apiKey: string, offset = 0, limit = 250): string {
  if (selection !== "stocks" && selection !== "items") throw new Error("Unsupported Torn selection.");
  const url = new URL(`https://api.torn.com/v2/torn/${selection}`);
  if (apiKey.trim()) url.searchParams.set("key", apiKey);
  if (selection === "items") {
    url.searchParams.set("offset", String(Math.max(0, Math.floor(offset))));
    url.searchParams.set("limit", String(Math.min(250, Math.max(1, Math.floor(limit)))));
  }
  return url.toString();
}
