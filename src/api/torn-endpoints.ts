export const TORN_API_V2 = "https://api.torn.com/v2";

export const USER_INVENTORY_CATEGORIES = [
  "Alcohol", "Artifact", "Book", "Booster", "Candy", "Car", "Clothing",
  "Collectible", "Defensive", "Drug", "Energy Drink", "Enhancer", "Flower",
  "Jewelry", "Material", "Medical", "Melee", "Other", "Plushie", "Primary",
  "Secondary", "Special", "Supply Pack", "Temporary", "Tool"
] as const;

export function buildUserInventoryUrl(apiKey: string, category: string, offset = 0, limit = 100): string {
  const normalized = USER_INVENTORY_CATEGORIES.find(value => value.toLowerCase() === category.trim().toLowerCase());
  if (!normalized) {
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
  "basic", "bars", "cooldowns", "job", "perks", "gym", "battlestats", "jobpoints", "money", "networth", "stocks", "refills", "personalstats", "honors", "merits", "travel", "travelinventory", "education", "missions", "organizedcrime", "virus", "skills", "criminalrecord", "property", "workstats", "medals", "races", "racingrecords"
]);

export const MEDAL_CATEGORIES = ["general","attacking","crimes","commitment","rank","level","networth"] as const;
export const HONOR_CATEGORIES = ["attacking","camo","weapons","education","crimes","drugs","jail","hospital","travel","gym","level","competitions","money","items","commitment","casino","missions","misc"] as const;

export function buildUserSelectionUrl(selection: string, apiKey: string, category?: string): string {
  if (!USER_SELECTIONS.has(selection)) throw new Error("Unsupported user selection.");
  const url = new URL(`${TORN_API_V2}/user/${selection}`);
  url.searchParams.set("key", apiKey);
  if ((selection === "honors" || selection === "medals") && category?.trim()) {
    const cat = category.trim().toLowerCase();
    if (!["all", "latest", ...(selection==="honors"?HONOR_CATEGORIES:MEDAL_CATEGORIES)].includes(cat)) throw new Error("Unsupported award category.");
    url.searchParams.set("cat", cat);
  }
  return url.toString();
}

export function buildTornSelectionUrl(selection: string, apiKey: string): string {
  if (!["stocks", "items", "honors", "merits", "bank", "companies", "education", "museum", "gyms", "calendar", "medals", "logtypes", "crimes"].includes(selection)) throw new Error("Unsupported Torn selection.");
  const url = new URL(`${TORN_API_V2}/torn/${selection}`);
  if (apiKey.trim()) url.searchParams.set("key", apiKey);
  if (selection === "items") url.searchParams.set("cat", "All");
  if (selection === "honors") url.searchParams.set("limit", "100");
  return url.toString();
}

/** Validate Torn's server-provided inventory pagination link before following it. */
export function buildNextInventoryUrl(next: string, apiKey: string): string | undefined {
  if (!next.trim()) return undefined;
  const url = new URL(next, TORN_API_V2);
  if (url.origin !== new URL(TORN_API_V2).origin || url.pathname !== "/v2/user/inventory") {
    throw new Error("Torn returned an unexpected inventory pagination URL.");
  }
  url.searchParams.set("key", apiKey);
  return url.toString();
}
