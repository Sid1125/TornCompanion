import { buildUserInventoryUrl, buildItemMarketUrl, buildUserSelectionUrl, buildTornSelectionUrl } from "../api/torn-endpoints";
import { hasInventoryRowsSchema, summarizeInventory } from "../api/inventory";
import { summarizeItemCatalogue } from "../api/item-catalogue";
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
  const pageSize = 250;
  const maxPages = 10;
  const items: unknown[] = [];
  let firstRaw: unknown;
  let total = Number.POSITIVE_INFINITY;
  let pagesFetched = 0;
  let schemaRecognised = true;

  for (let offset = 0; pagesFetched < maxPages && offset < total; offset += pageSize) {
    const url = buildUserInventoryUrl(key, category, offset, pageSize);
    const response = await fetch(url, { method: "GET", cache: "no-store" });
    const payload = await response.json() as {
      error?: { error?: string; code?: number };
      pagination?: { total?: number; limit?: number };
    };
    if (!response.ok || payload?.error) {
      const error = new Error(payload?.error?.error ?? `Torn API returned HTTP ${response.status}`) as Error & { code?: number };
      error.code = payload?.error?.code;
      throw error;
    }
    if (pagesFetched === 0) firstRaw = payload;
    if (!hasInventoryRowsSchema(payload)) { schemaRecognised = false; break; }
    const rows = summarizeInventory(payload);
    if (!rows.length) break;
    items.push(...rows);
    pagesFetched += 1;
    if (typeof payload.pagination?.total === "number") total = payload.pagination.total;
    else if (rows.length < pageSize) break;
  }

  return {
    inventory: items,
    pagination: { offset: 0, limit: pageSize, total: Number.isFinite(total) ? total : items.length },
    pagesFetched,
    schemaRecognised,
    truncated: (Number.isFinite(total) && items.length < total) || (pagesFetched === maxPages && items.length === pageSize * maxPages),
    rawFirstPage: firstRaw
  };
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

chrome.alarms.onAlarm.addListener(alarm => {
  if (alarm.name.startsWith("tc-reminder:")) {
    const label = alarm.name.slice("tc-reminder:".length) || "Torn reminder";
    try {
      chrome.notifications.create({
        type: "basic",
        iconUrl: chrome.runtime.getURL("icons/icon128.svg"),
        title: "Torn Companion",
        message: label + " is ready to check. Open Torn and confirm in-game."
      });
    } catch {
      // Reminder alarms must remain harmless if the browser suppresses notifications.
    }
  }
});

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

      if (message?.type === "COMPANION_SET_REMINDER") {
        const seconds = Number(message.seconds);
        const label = String(message.label ?? "Cooldown").replace(/[^a-zA-Z0-9 -]/g, "").slice(0, 32);
        if (!Number.isFinite(seconds) || seconds <= 0 || seconds > 7 * 24 * 60 * 60) {
          throw new Error("Reminder duration must be between 1 second and 7 days.");
        }
        const alarmName = "tc-reminder:" + label;
        await chrome.alarms.clear(alarmName);
        await chrome.alarms.create(alarmName, { when: Date.now() + Math.ceil(seconds * 1000) });
        sendResponse({ ok: true, reminderAt: Date.now() + Math.ceil(seconds * 1000) });
        return;
      }

      if (message?.type === "COMPANION_GET_STATUS") {
        sendResponse({ ok: true, connected: Boolean(await getKey()) });
        return;
      }

      if (message?.type === "COMPANION_MARKET_PRICE") {
        const key = await getKey();
        if (!key) throw new Error("Connect your Torn API key before requesting market quotes.");
        const itemId = Number(message.itemId);
        const url = buildItemMarketUrl(itemId, key);
        const response = await fetch(url, { method: "GET", cache: "no-store" });
        const payload = await response.json() as { error?: { error?: string; code?: number } };
        if (!response.ok || payload?.error) {
          const code = payload?.error?.code;
          if ([2, 13, 18].includes(code ?? -1)) await chrome.storage.session.remove(KEY_NAME);
          sendResponse({
            ok: false,
            connected: ![2, 13, 18].includes(code ?? -1),
            error: payload?.error?.error ?? "Torn item-market lookup failed.",
            errorCode: code
          });
          return;
        }
        sendResponse({ ok: true, data: summarizeMarketPrice(payload), itemId, updatedAt: Date.now() });
        return;
      }

      if (message?.type === "COMPANION_TORN_SELECTION") {
        const key = await getKey();
        if (!key) throw new Error("Connect your Torn API key first.");
        const selection = String(message.selection ?? "");
        if (selection === "stocks") {
          const url = buildTornSelectionUrl(selection, key);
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
        if (selection === "items") {
          const pageSize = 250;
          const maxPages = 10;
          const items: unknown[] = [];
          let rawFirstPage: unknown;
          let total = Number.POSITIVE_INFINITY;
          let pagesFetched = 0;
          for (let offset = 0; pagesFetched < maxPages && offset < total; offset += pageSize) {
            const url = buildTornSelectionUrl(selection, key, offset, pageSize);
            const response = await fetch(url, { method: "GET", cache: "no-store" });
            const payload = await response.json() as { error?: { error?: string; code?: number }; pagination?: { total?: number } };
            if (!response.ok || payload?.error) {
              const code = payload?.error?.code;
              if ([2, 13, 18].includes(code ?? -1)) await chrome.storage.session.remove(KEY_NAME);
              sendResponse({ ok: false, connected: ![2, 13, 18].includes(code ?? -1), error: payload?.error?.error ?? "Torn item catalogue request failed.", errorCode: code });
              return;
            }
            if (pagesFetched === 0) rawFirstPage = payload;
            const rows = summarizeItemCatalogue(payload);
            if (!rows.length) break;
            items.push(...rows);
            pagesFetched += 1;
            if (typeof payload.pagination?.total === "number") total = payload.pagination.total;
            else if (rows.length < pageSize) break;
          }
          sendResponse({
            ok: true,
            data: {
              items,
              pagesFetched,
              pagination: { total: Number.isFinite(total) ? total : items.length },
              truncated: (Number.isFinite(total) && items.length < total) || (pagesFetched === maxPages && items.length === pageSize * maxPages),
              rawFirstPage
            },
            selection,
            updatedAt: Date.now()
          });
          return;
        }
        throw new Error("Unsupported Torn catalogue selection.");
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
        if (category.length > 40) throw new Error("Inventory category is too long.");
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
