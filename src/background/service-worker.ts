chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create("companion-heartbeat", { periodInMinutes: 5 });
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name !== "companion-heartbeat") return;
  // Future: reconcile persisted reminders and due, permitted API refreshes.
  // Never scrape Torn pages or perform gameplay actions here.
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "COMPANION_PING") {
    sendResponse({ ok: true, version: chrome.runtime.getManifest().version });
  }
  return true;
});