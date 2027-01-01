import { buildUserInventoryUrl } from "./torn-endpoints";

export interface InventoryItem {
  id?: number;
  name: string;
  quantity?: number;
  category?: string;
}
export const buildInventoryRequestUrl = buildUserInventoryUrl;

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
      const mapped: Array<Record<string, unknown>> = Object.entries(nested).map(([id, value]) => ({ id: Number(id), ...(asRecord(value) ?? {}) }));
      if (mapped.some(item => typeof item.name === "string")) return mapped;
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
    if (!item || item.equipped === true || item.faction_owned === true) return [];
    const name = typeof item.name === "string" ? item.name.trim() : "";
    if (!name) return [];
    const id = finite(item.id) ?? finite(item.ID) ?? finite(item.item_id);
    const quantity = finite(item.quantity) ?? finite(item.amount) ?? finite(item.qty);
    const category = typeof item.category === "string" ? item.category : typeof item.type === "string" ? item.type : undefined;
    return [{ id, name, quantity, category }];
  });
}

export function hasInventoryRowsSchema(payload: unknown): boolean {
  const rows = findRows(payload);
  return rows !== undefined && rows.every(row => {
    const item = asRecord(row);
    return typeof item?.name === "string" && (finite(item.quantity) ?? finite(item.amount) ?? finite(item.qty)) !== undefined;
  });
}
