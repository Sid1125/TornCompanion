const API_BASE = "https://api.torn.com/v2";
const KEY_NAME = "tornApiKey";

type ApiSelection = "user/basic" | "user/bars" | "user/cooldowns";

async function getKey(): Promise<string | undefined> {
  const result = await chrome.storage.session.get(KEY_NAME);
  return result[KEY_NAME];
}

async function requestSelection(selection: ApiSelection, key: string) {
  const url = new URL(`${API_BASE}/${selection}`);
  url.searchParams.set("key", key);
  const response = await fetch(url.toString(), { method: "GET", cache: "no-store" });
  const payload = await response.json();
  if (!response.ok || payload?.error) {
    const message = payload?.error?.error ?? `Torn API returned HTTP ${response.status}`;
    throw new Error(message);
  }
  return payload;
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create("companion-reminder-check", { periodInMinutes: 1 });
});

chrome.alarms.onAlarm.addListener(() => {
  // Reminder reconciliation will be implemented against persisted local reminders.
  // No Torn page scraping or gameplay actions run in the background.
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

      if (message?.type === "COMPANION_REFRESH") {
        const key = await getKey();
        if (!key) throw new Error("Connect your Torn API key first.");
        const [basic, bars, cooldowns] = await Promise.all([
          requestSelection("user/basic", key),
          requestSelection("user/bars", key),
          requestSelection("user/cooldowns", key)
        ]);
        sendResponse({ ok: true, data: { basic, bars, cooldowns }, updatedAt: Date.now() });
        return;
      }

      sendResponse({ ok: false, error: "Unknown companion message." });
    } catch (error) {
      sendResponse({ ok: false, error: error instanceof Error ? error.message : "Unexpected error." });
    }
  })();
  return true;
});