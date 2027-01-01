export interface InventoryItem {
  id?: number;
  name: string;
  quantity?: number;
  category?: string;
}
export function buildInventoryRequestUrl(category: string, apiKey: string): string {
  const normalizedCategory = category.trim();
  if (!normalizedCategory || normalizedCategory.length > 40) throw new Error("Enter a valid inventory category.");
  if (!/^[a-zA-Z0-9]{16}$/.test(apiKey)) throw new Error("Torn API keys must be 16 characters.");
  const url = new URL("https://api.torn.com/user/");
  url.searchParams.set("selections", "inventory");
  url.searchParams.set("cat", normalizedCategory);
  url.searchParams.set("key", apiKey);
  return url.toString();
}
function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown> : undefined;
}
function finite(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}
function findRows(payload: unknown): unknown[] | undefined {
  if (Array.isArray(payload)) return payload;
  const root = asRecord(payload);
  if (!root) return undefined;
  for (const key of ["inventory", "items", "data"]) {
    const value = root[key];
    if (Array.isArray(value)) return value;
    const nested = asRecord(value);
    if (nested) {
      for (const nestedKey of ["inventory", "items"]) {
        if (Array.isArray(nested[nestedKey])) return nested[nestedKey] as unknown[];
      }
    }
  }
  return undefined;
}
/** Best-effort display adapter only; raw API data is retained for schema inspection. */
export function summarizeInventory(payload: unknown): InventoryItem[] {
  const rows = findRows(payload);
  if (!rows) return [];
  return rows.flatMap(row => {
    const item = asRecord(row);
    if (!item) return [];
    const name = typeof item.name === "string" ? item.name.trim() : "";
    if (!name) return [];
    const id = finite(item.id) ?? finite(item.ID);
    const quantity = finite(item.quantity) ?? finite(item.qty);
    const category = typeof item.category === "string" ? item.category : undefined;
    return [{ id, name, quantity, category }];
  });
}
