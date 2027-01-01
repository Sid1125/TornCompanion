import { buildUserInventoryUrl, buildNextInventoryUrl, buildItemMarketUrl, buildUserSelectionUrl, buildTornSelectionUrl } from "../api/torn-endpoints";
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

import { API_SELECTION_CACHE_TTL_MS, barReminderDelaySeconds, isFreshCache } from "../api/intelligence";
const selectionInFlight = new Map<ApiSelection, Promise<unknown>>();

async function requestSelection(selection: ApiSelection, key: string): Promise<unknown> {
  const cacheKey = "tc:api-cache:" + selection.replace("/", ":");
  const cached = await chrome.storage.local.get(cacheKey);
  const entry = cached[cacheKey] as { data?: unknown; updatedAt?: number } | undefined;
  if (entry && typeof entry.updatedAt === "number" && isFreshCache(entry.updatedAt, API_SELECTION_CACHE_TTL_MS[selection]) && entry.data !== undefined) {
    return entry.data;
  }
  const pending = selectionInFlight.get(selection);
  if (pending) return pending;

  const task = (async () => {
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
    // Cache account data locally, never the API key or a URL containing it.
    await chrome.storage.local.set({ [cacheKey]: { data: payload, updatedAt: Date.now() } });
    return payload;
  })();
  selectionInFlight.set(selection, task);
  try { return await task; }
  finally { selectionInFlight.delete(selection); }
}

function cooldownSeconds(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return Math.max(0, value);
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const item = value as Record<string, unknown>;
  const seconds = typeof item.time === "number" ? item.time : typeof item.remaining === "number" ? item.remaining : undefined;
  return seconds !== undefined && Number.isFinite(seconds) ? Math.max(0, seconds) : undefined;
}

async function syncCooldownReminders(payload: unknown): Promise<void> {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return;
  const root = payload as Record<string, unknown>;
  const cooldowns = root.cooldowns && typeof root.cooldowns === "object" ? root.cooldowns as Record<string, unknown> : root;
  for (const [key, label] of [["drug", "Drug cooldown"], ["booster", "Booster cooldown"], ["medical", "Medical cooldown"]] as const) {
    const seconds = cooldownSeconds(cooldowns[key]);
    const alarmName = "tc-auto:" + key;
    if (seconds === undefined || seconds <= 0) {
      await chrome.alarms.clear(alarmName);
      continue;
    }
    await chrome.alarms.clear(alarmName);
    await chrome.alarms.create(alarmName, { when: Date.now() + Math.ceil(seconds * 1000) });
  }
}

async function requestInventory(category: string, key: string): Promise<unknown> {
  const pageSize = 250;
  const maxPages = 10;
  const items: unknown[] = [];
  let firstRaw: unknown;
  let pagesFetched = 0;
  let schemaRecognised = true;
  let nextUrl: string | undefined = buildUserInventoryUrl(key, category, 0, pageSize);

  while (nextUrl && pagesFetched < maxPages) {
    const response = await fetch(nextUrl, { method: "GET", cache: "no-store" });
    const payload = await response.json() as {
      error?: { error?: string; code?: number };
      _metadata?: { links?: { next?: string | null } };
    };
    if (!response.ok || payload?.error) {
      const error = new Error(payload?.error?.error ?? `Torn API returned HTTP ${response.status}`) as Error & { code?: number };
      error.code = payload?.error?.code;
      throw error;
    }
    if (pagesFetched === 0) firstRaw = payload;
    if (!hasInventoryRowsSchema(payload)) { schemaRecognised = false; break; }
    const rows = summarizeInventory(payload);
    items.push(...rows);
    pagesFetched += 1;
    const rawNext = payload._metadata?.links?.next;
    nextUrl = rawNext ? buildNextInventoryUrl(rawNext, key) : undefined;
  }

  return {
    inventory: items,
    pagesFetched,
    pagination: { total: items.length },
    schemaRecognised,
    truncated: Boolean(nextUrl),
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

async function syncBarReminders(payload: unknown): Promise<void> {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return;
  const root = payload as Record<string, unknown>;
  const bars = root.bars && typeof root.bars === "object" ? root.bars as Record<string, unknown> : root;
  for (const key of ["energy", "nerve"] as const) {
    const raw = bars[key];
    const alarmName = "tc-auto:" + key;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      await chrome.alarms.clear(alarmName);
      continue;
    }
    const item = raw as Record<string, unknown>;
    const delay = barReminderDelaySeconds({
      current: Number(item.current),
      maximum: Number(item.maximum),
      increment: Number(item.increment),
      interval: Number(item.interval)
    });
    if (delay === undefined) {
      await chrome.alarms.clear(alarmName);
      continue;
    }
    await chrome.alarms.clear(alarmName);
    await chrome.alarms.create(alarmName, { when: Date.now() + Math.max(1, delay) * 1000 });
  }
}

async function clearCachedAccountData(): Promise<void> {
  const all = await chrome.storage.local.get(null);
  const keys = Object.keys(all).filter(name => name.startsWith("tc:api-cache:"));
  if (keys.length) await chrome.storage.local.remove(keys);
}

chrome.alarms.onAlarm.addListener(alarm => {
  if (alarm.name.startsWith("tc-reminder:") || alarm.name.startsWith("tc-auto:")) {
    const label = alarm.name.startsWith("tc-auto:") ? alarm.name.slice("tc-auto:".length) + " cooldown" : alarm.name.slice("tc-reminder:".length) || "Torn reminder";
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
        await clearCachedAccountData();
        sendResponse({ ok: true });
        return;
      }

      if (message?.type === "COMPANION_CLEAR_KEY") {
        await chrome.storage.session.remove(KEY_NAME);
        await clearCachedAccountData();
        for (const name of ["energy", "nerve", "drug", "booster", "medical"]) await chrome.alarms.clear("tc-auto:" + name);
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
        if (["stocks", "honors", "merits", "bank"].includes(selection)) {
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
          // API v1's torn -> items selection returns the full public catalogue
          // in one response. Do not invent pagination by repeating this request.
          const url = buildTornSelectionUrl(selection, key);
          const response = await fetch(url, { method: "GET", cache: "no-store" });
          const payload = await response.json() as { error?: { error?: string; code?: number } };
          if (!response.ok || payload?.error) {
            const code = payload?.error?.code;
            if ([2, 13, 18].includes(code ?? -1)) await chrome.storage.session.remove(KEY_NAME);
            sendResponse({ ok: false, connected: ![2, 13, 18].includes(code ?? -1), error: payload?.error?.error ?? "Torn item catalogue request failed.", errorCode: code });
            return;
          }
          const items = summarizeItemCatalogue(payload);
          sendResponse({
            ok: true,
            data: { items, pagesFetched: 1, pagination: { total: items.length }, truncated: false, rawFirstPage: payload },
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
        const category = typeof message.category === "string" ? message.category : undefined;
        const url = buildUserSelectionUrl(selection, key, category);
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
        if (cooldowns.ok) await syncCooldownReminders(cooldowns.data);
        if (bars.ok) await syncBarReminders(bars.data);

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
