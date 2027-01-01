export interface ItemCatalogueEntry {
  id: number;
  name: string;
  category?: string;
}
type Rec = Record<string, unknown>;
function rec(value: unknown): Rec | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Rec : undefined;
}
function num(value: unknown): number | undefined {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : undefined;
}
export function summarizeItemCatalogue(payload: unknown): ItemCatalogueEntry[] {
  const root = rec(payload);
  const source = root?.items ?? root?.data ?? payload;
  const rows = Array.isArray(source) ? source : rec(source) ? Object.entries(rec(source)!).map(([id, item]) => ({ id: Number(id), ...(rec(item) ?? {}) })) : [];
  return rows.flatMap(row => {
    const item = rec(row);
    const id = num(item?.id) ?? num(item?.ID) ?? num(item?.item_id);
    const name = typeof item?.name === "string" ? item.name.trim() : "";
    if (!id || !name) return [];
    return [{ id, name, category: typeof item?.type === "string" ? item.type : typeof item?.category === "string" ? item.category : undefined }];
  });
}
