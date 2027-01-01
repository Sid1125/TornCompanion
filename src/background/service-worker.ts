import { buildUserInventoryUrl, buildItemMarketUrl, buildUserSelectionUrl } from "../api/torn-endpoints";
import { summarizeMarketPrice } from "../api/market";

const API_BASE = "https://api.torn.com/v2";
const KEY_NAME = "tornApiKey";

type ApiSelection = "user/basic" | "user/bars" | "user/cooldowns";
type ApiSection =
  | { ok: true; data: unknown }
  | { ok: false; error: string; errorCode?: number };

async function getKey(): Promise<string | undefined> {
  const result = await chrome.storage.session.get(KEY_NAME);
  return result[KEY_NAME];
}

async function requestSelection(selection: ApiSelection, key: string): Promise<unknown> {
  const url = new URL(`${API_BASE}/${selection}`);
  url.searchParams.set("key", key);
  const response = await fetch(url.toString(), { method: "GET", cache: "no-store" });
  const payload = await response.json() as { error?: { error?: string; code?: number } };

  if (!response.ok || payload?.error) {
    const message = payload?.error?.error ?? `Torn API returned HTTP ${response.status}`;
    const error = new Error(message) as Error & { code?: number };
    error.code = payload?.error?.code;
    throw error;
  }
  return payload;
}

async function requestInventory(category: string, key: string): Promise<unknown> {
  const url = buildUserInventoryUrl(key, category);
  const response = await fetch(url, { method: "GET", cache: "no-store" });
  const payload = await response.json() as { error?: { error?: string; code?: number } };
  if (!response.ok || payload?.error) {
    const error = new Error(payload?.error?.error ?? `Torn API returned HTTP ${response.status}`) as Error & { code?: number };
    error.code = payload?.error?.code;
    throw error;
  }
  return payload;
}

async function safeSelection(selection: ApiSelection, key: string): Promise<ApiSection> {
  try {
    return { ok: true, data: await requestSelection(selection, key) };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Unexpected API error.",
      errorCode: typeof error === "object" && error !== null && "code" in error && typeof error.code === "number" ? error.code : undefined
    };
  }
}

chrome.runtime.onInstalled.addListener(() => {
  // Reserved for local reminders; no background API polling is enabled.
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  (async () => {
    try {
      if (message?.type === "COMPANION_SET_KEY") {
        const key = String(message.key ?? "").trim();
        if (!/^[a-zA-Z0-9]{16}$/.test(key)) throw new Error("Torn API keys must be 16 characters.");
        await chrome.storage.session.set({ [KEY_NAME]: key });
        sendResponse({ ok: true });
        return;
      }

      if (message?.type === "COMPANION_CLEAR_KEY") {
        await chrome.storage.session.remove(KEY_NAME);
        sendResponse({ ok: true });
        return;
      }

      if (message?.type === "COMPANION_GET_STATUS") {
        sendResponse({ ok: true, connected: Boolean(await getKey()) });
        return;
      }

      if (message?.type === "COMPANION_MARKET_PRICE") {
        const itemId = Number(message.itemId);
        const url = buildItemMarketUrl(itemId, "");
        const response = await fetch(url, { method: "GET", cache: "no-store" });
        const payload = await response.json() as unknown;
        if (!response.ok || (payload && typeof payload === "object" && "error" in payload)) {
          throw new Error("Torn item-market lookup failed.");
        }
        sendResponse({ ok: true, data: summarizeMarketPrice(payload), itemId, updatedAt: Date.now() });
        return;
      }

      if (message?.type === "COMPANION_SELECTION") {
        const key = await getKey();
        if (!key) throw new Error("Connect your Torn API key first.");
        const selection = String(message.selection ?? "");
        const url = buildUserSelectionUrl(selection, key);
        const response = await fetch(url, { method: "GET", cache: "no-store" });
        const payload = await response.json() as { error?: { error?: string; code?: number } };
        if (!response.ok || payload?.error) {
          const code = payload?.error?.code;
          if ([2, 13, 18].includes(code ?? -1)) await chrome.storage.session.remove(KEY_NAME);
          sendResponse({ ok: false, connected: ![2, 13, 18].includes(code ?? -1), error: payload?.error?.error ?? "Torn API request failed.", errorCode: code });
          return;
        }
        sendResponse({ ok: true, data: payload, selection, updatedAt: Date.now() });
        return;
      }

      if (message?.type === "COMPANION_INVENTORY") {
        const key = await getKey();
        if (!key) throw new Error("Connect your Torn API key first.");
        const category = String(message.category ?? "").trim();
        if (!category || category.length > 40) throw new Error("Enter a valid inventory category.");
        try {
          const inventory = await requestInventory(category, key);
          sendResponse({ ok: true, data: inventory, category, updatedAt: Date.now() });
        } catch (error) {
          const code = typeof error === "object" && error !== null && "code" in error && typeof error.code === "number" ? error.code : undefined;
          if ([2, 13, 18].includes(code ?? -1)) {
            await chrome.storage.session.remove(KEY_NAME);
            sendResponse({ ok: false, connected: false, error: error instanceof Error ? error.message : "Torn API error." });
            return;
          }
          sendResponse({ ok: false, error: error instanceof Error ? error.message : "Inventory request failed." });
        }
        return;
      }

      if (message?.type === "COMPANION_REFRESH") {
        const key = await getKey();
        if (!key) throw new Error("Connect your Torn API key first.");

        // Validate the key with one request first. Torn warns that repeated
        // requests with an invalid key can trigger a temporary IP block.
        const basic = await safeSelection("user/basic", key);
        if (!basic.ok && [2, 13, 18].includes(basic.errorCode ?? -1)) {
          await chrome.storage.session.remove(KEY_NAME);
          sendResponse({ ok: false, connected: false, error: basic.error });
          return;
        }

        const bars = await safeSelection("user/bars", key);
        if (!bars.ok && [2, 13, 18].includes(bars.errorCode ?? -1)) {
          await chrome.storage.session.remove(KEY_NAME);
          sendResponse({ ok: false, connected: false, error: bars.error });
          return;
        }

        const cooldowns = await safeSelection("user/cooldowns", key);
        if (!cooldowns.ok && [2, 13, 18].includes(cooldowns.errorCode ?? -1)) {
          await chrome.storage.session.remove(KEY_NAME);
          sendResponse({ ok: false, connected: false, error: cooldowns.error });
          return;
        }

        sendResponse({
          ok: true,
          data: { basic, bars, cooldowns },
          updatedAt: Date.now()
        });
        return;
      }

      sendResponse({ ok: false, error: "Unknown companion message." });
    } catch (error) {
      sendResponse({ ok: false, error: error instanceof Error ? error.message : "Unexpected error." });
    }
  })();
  return true;
});
