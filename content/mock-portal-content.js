// content/mock-portal-content.js
// Bridges the background service worker and the mock portal page script.
// Content scripts run in an isolated JS world, so the bridge to the page's
// own script (mock-portal.js) is window CustomEvents, not direct calls.
// Plain classic script (no ES module import/export) — keep message type
// strings in sync with modules/messaging.js.

window.addEventListener("step-pilot-mock-portal-ready", (event) => {
  chrome.runtime.sendMessage({
    type: "MOCK_PORTAL_READY",
    payload: { exerciseCount: event.detail?.exerciseCount ?? null }
  });
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "LOAD_EXERCISE") {
    window.dispatchEvent(
      new CustomEvent("step-pilot-load-exercise", {
        detail: { exerciseNumber: message.payload.exerciseNumber }
      })
    );
    sendResponse({ ok: true });
  }
});
