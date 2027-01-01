const API_BASE = "https://api.torn.com/v2";

export class TornApiError extends Error {
  constructor(message: string, public readonly status?: number) {
    super(message);
    this.name = "TornApiError";
  }
}

/** Read-only Torn API v2 client. Call only documented endpoints and selections. */
export async function tornGet<T>(path: string, apiKey: string): Promise<T> {
  if (!apiKey.trim()) throw new TornApiError("API key is missing.");
  if (path.startsWith("/") || path.includes("..") || path.includes("?")) {
    throw new TornApiError("Invalid API path.");
  }

  const url = new URL(`${API_BASE}/${path}`);
  url.searchParams.set("key", apiKey);
  const response = await fetch(url, { method: "GET", cache: "no-store" });
  if (!response.ok) throw new TornApiError(`Torn API returned HTTP ${response.status}.`, response.status);

  const payload = await response.json() as T & { error?: { error?: string } };
  if (payload && typeof payload === "object" && "error" in payload && payload.error) {
    throw new TornApiError(payload.error.error ?? "Torn API error.");
  }
  return payload;
}