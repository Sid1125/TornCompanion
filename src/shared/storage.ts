import type { JumpPreset } from "./types";

export interface CompanionPreferences {
  theme: "dark" | "light" | "system";
  hudEnabled: boolean;
  hudPosition: "left" | "right";
  compactMode: boolean;
}

const DEFAULT_PREFERENCES: CompanionPreferences = {
  theme: "dark", hudEnabled: true, hudPosition: "right", compactMode: false
};

export async function getPreferences(): Promise<CompanionPreferences> {
  const result = await chrome.storage.sync.get("preferences");
  return { ...DEFAULT_PREFERENCES, ...(result.preferences ?? {}) };
}

export async function savePreferences(preferences: CompanionPreferences) {
  await chrome.storage.sync.set({ preferences });
}

export async function getJumpPresets(): Promise<JumpPreset[]> {
  const result = await chrome.storage.sync.get("jumpPresets");
  return Array.isArray(result.jumpPresets) ? result.jumpPresets : [];
}

export async function saveJumpPresets(jumpPresets: JumpPreset[]) {
  await chrome.storage.sync.set({ jumpPresets });
}

export async function setSessionApiKey(apiKey: string) {
  await chrome.storage.session.set({ tornApiKey: apiKey });
}

export async function getSessionApiKey(): Promise<string | undefined> {
  const result = await chrome.storage.session.get("tornApiKey");
  return result.tornApiKey;
}

export async function clearSessionApiKey() {
  await chrome.storage.session.remove("tornApiKey");
}