// modules/messaging.js
// Shared message-type contract between the popup, options page and the
// background service worker. Content scripts can't use ES module imports,
// so they hardcode the same string literals — keep both in sync.

export const MESSAGE_TYPES = Object.freeze({
  // Popup -> background
  GET_STATE: "GET_STATE",
  SET_ENABLED: "SET_ENABLED",
  UPDATE_SETTINGS: "UPDATE_SETTINGS",
  START_SESSION: "START_SESSION",
  PAUSE_SESSION: "PAUSE_SESSION",
  STOP_SESSION: "STOP_SESSION",
  OPEN_MOCK_PORTAL: "OPEN_MOCK_PORTAL",

  // Options -> background
  ADD_ALLOWLIST_DOMAIN: "ADD_ALLOWLIST_DOMAIN",
  REMOVE_ALLOWLIST_DOMAIN: "REMOVE_ALLOWLIST_DOMAIN",

  // background -> popup (broadcast)
  STATE_UPDATED: "STATE_UPDATED",

  // mock-portal content script <-> background
  MOCK_PORTAL_READY: "MOCK_PORTAL_READY",
  LOAD_EXERCISE: "LOAD_EXERCISE",
  EXERCISE_ACK: "EXERCISE_ACK",
  SHOW_SUGGESTION: "SHOW_SUGGESTION",

  // real-portal (allowlisted) content script -> background, read-only
  PORTAL_SCAN_RESULT: "PORTAL_SCAN_RESULT",
  ANALYZE_EXERCISE: "ANALYZE_EXERCISE"
});

export async function sendToBackground(type, payload = {}) {
  try {
    return await chrome.runtime.sendMessage({ type, payload });
  } catch (error) {
    // Service worker may be asleep/restarting; callers treat a null
    // response as "no-op" rather than crashing the UI.
    console.warn(`[STEP Pilot] message ${type} failed:`, error);
    return null;
  }
}
