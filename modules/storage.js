// modules/storage.js
// Thin wrapper around chrome.storage.local. Every other module reads/writes
// settings through here so the persistence shape only has to change in one
// place as later phases add fields (classifier config, AI provider keys, etc).

export const STORAGE_KEY = "stepPilotState";
export const MAX_LOG_ENTRIES = 200;

export const DEFAULT_STATE = {
  enabled: false,
  startExercise: 1,
  endExercise: 10,
  backgroundProcessing: false,
  sessionStatus: "idle", // idle | running | paused | stopped | error
  currentExercise: null,
  progress: { completed: 0, total: 0 },
  allowlist: [], // array of { domain, addedAt }
  log: [], // array of { timestamp, level, message }
  aiApiKey: "" // Anthropic API key, user-supplied via the options page
};

export async function getState() {
  const stored = await chrome.storage.local.get(STORAGE_KEY);
  const state = stored[STORAGE_KEY];
  if (!state) return structuredClone(DEFAULT_STATE);
  // Merge so new fields added in future phases get sane defaults for
  // installs that already have a persisted state from an older version.
  return { ...structuredClone(DEFAULT_STATE), ...state };
}

export async function setState(partial) {
  const current = await getState();
  const next = { ...current, ...partial };
  await chrome.storage.local.set({ [STORAGE_KEY]: next });
  return next;
}

export async function appendLog(message, level = "info") {
  const current = await getState();
  const entry = { timestamp: Date.now(), level, message };
  const log = [...current.log, entry].slice(-MAX_LOG_ENTRIES);
  await chrome.storage.local.set({ [STORAGE_KEY]: { ...current, log } });
  return entry;
}

export async function addAllowlistDomain(domain) {
  const current = await getState();
  if (current.allowlist.some((entry) => entry.domain === domain)) {
    return current.allowlist;
  }
  const allowlist = [...current.allowlist, { domain, addedAt: Date.now() }];
  await setState({ allowlist });
  return allowlist;
}

export async function removeAllowlistDomain(domain) {
  const current = await getState();
  const allowlist = current.allowlist.filter((entry) => entry.domain !== domain);
  await setState({ allowlist });
  return allowlist;
}
