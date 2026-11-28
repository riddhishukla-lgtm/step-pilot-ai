// background/service-worker.js
// Central coordinator: owns persisted state, drives the TaskManager demo
// loop, (un)registers read-only reader content scripts for allowlisted
// domains, and relays everything to the popup/options UI.

import { getState, setState, appendLog, addAllowlistDomain, removeAllowlistDomain } from "../modules/storage.js";
import { MESSAGE_TYPES } from "../modules/messaging.js";
import { domainToOrigins, domainToMatchPatterns, contentScriptIdFor, isValidDomain, normalizeDomain } from "../modules/domain-allowlist.js";
import { TaskManager } from "../modules/task-manager.js";
import { MOCK_PORTAL_URL } from "../modules/constants.js";

let popupConnected = false;
// chrome.tabs.query({ url }) silently returns no matches unless the
// extension holds the "tabs" permission or host_permissions for that URL —
// neither of which we request — so we track the mock portal's tab ourselves
// instead of re-querying by URL on every open/Start.
let mockPortalTabId = null;

chrome.tabs.onRemoved.addListener((tabId) => {
  if (tabId === mockPortalTabId) mockPortalTabId = null;
});

const taskManager = new TaskManager({
  onStateChange: broadcastState
});

function broadcastState(state) {
  chrome.runtime.sendMessage({ type: MESSAGE_TYPES.STATE_UPDATED, payload: state }).catch(() => {
    // No popup listening right now — fine, state is already persisted.
  });
}

chrome.runtime.onInstalled.addListener(async () => {
  const state = await getState();
  await setState(state); // ensures defaults are written on first install
  await reconcileAllowlistContentScripts();
});

chrome.runtime.onStartup.addListener(() => {
  reconcileAllowlistContentScripts();
});

// Re-register dynamic content scripts for every allowlisted domain. Needed
// because registrations don't survive a browser restart.
async function reconcileAllowlistContentScripts() {
  const state = await getState();
  const existing = await chrome.scripting.getRegisteredContentScripts();
  const existingIds = new Set(existing.map((s) => s.id));

  for (const entry of state.allowlist) {
    const id = contentScriptIdFor(entry.domain);
    if (existingIds.has(id)) continue;
    try {
      await chrome.scripting.registerContentScripts([
        {
          id,
          matches: domainToMatchPatterns(entry.domain),
          js: ["content/portal-reader-content.js"],
          runAt: "document_idle"
        }
      ]);
    } catch (error) {
      console.warn(`[STEP Pilot] could not re-register reader for ${entry.domain}:`, error);
    }
  }
}

async function findOrOpenMockPortalTab() {
  if (mockPortalTabId !== null) {
    try {
      await chrome.tabs.update(mockPortalTabId, { active: true });
      return mockPortalTabId;
    } catch (error) {
      mockPortalTabId = null; // tab was closed since we last checked
    }
  }
  const created = await chrome.tabs.create({ url: MOCK_PORTAL_URL });
  mockPortalTabId = created.id;
  return created.id;
}

async function handleAddAllowlistDomain(rawDomain) {
  const domain = normalizeDomain(rawDomain || "");
  if (!isValidDomain(domain)) {
    return { ok: false, error: "Enter a valid domain, e.g. example.com" };
  }

  const granted = await chrome.permissions.request({ origins: domainToOrigins(domain) });
  if (!granted) {
    return { ok: false, error: "Permission denied for that domain." };
  }

  await chrome.scripting.registerContentScripts([
    {
      id: contentScriptIdFor(domain),
      matches: domainToMatchPatterns(domain),
      js: ["content/portal-reader-content.js"],
      runAt: "document_idle"
    }
  ]);

  const allowlist = await addAllowlistDomain(domain);
  await appendLog(`Added "${domain}" to the read-only allowlist.`, "info");
  return { ok: true, allowlist };
}

async function handleRemoveAllowlistDomain(rawDomain) {
  const domain = normalizeDomain(rawDomain || "");
  try {
    await chrome.scripting.unregisterContentScripts({ ids: [contentScriptIdFor(domain)] });
  } catch (error) {
    // Already unregistered — fine.
  }
  await chrome.permissions.remove({ origins: domainToOrigins(domain) }).catch(() => {});
  const allowlist = await removeAllowlistDomain(domain);
  await appendLog(`Removed "${domain}" from the allowlist.`, "info");
  return { ok: true, allowlist };
}

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== "popup") return;
  popupConnected = true;
  port.onDisconnect.addListener(async () => {
    popupConnected = false;
    const state = await getState();
    if (!state.backgroundProcessing && taskManager.isRunning()) {
      await taskManager.pause();
      await appendLog("Popup closed — session auto-paused (background processing is off).", "warn");
    }
  });
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  handleMessage(message, sender).then(sendResponse);
  return true; // keep the message channel open for the async response
});

async function handleMessage(message, sender) {
  const { type, payload } = message || {};

  switch (type) {
    case MESSAGE_TYPES.GET_STATE:
      return getState();

    case MESSAGE_TYPES.SET_ENABLED: {
      const state = await setState({ enabled: Boolean(payload?.enabled) });
      await appendLog(`Extension turned ${state.enabled ? "ON" : "OFF"}.`, "info");
      if (!state.enabled && taskManager.isRunning()) {
        await taskManager.stop();
      }
      return state;
    }

    case MESSAGE_TYPES.UPDATE_SETTINGS: {
      return setState(payload || {});
    }

    case MESSAGE_TYPES.OPEN_MOCK_PORTAL: {
      await findOrOpenMockPortalTab();
      return getState();
    }

    case MESSAGE_TYPES.START_SESSION: {
      const tabId = await findOrOpenMockPortalTab();
      taskManager.setMockPortalTab(tabId);
      // Give the tab a moment to finish loading before the first dispatch.
      await new Promise((resolve) => setTimeout(resolve, 600));
      await taskManager.start();
      return getState();
    }

    case MESSAGE_TYPES.PAUSE_SESSION: {
      const state = await getState();
      if (state.sessionStatus === "paused") {
        await taskManager.resume();
      } else {
        await taskManager.pause();
      }
      return getState();
    }

    case MESSAGE_TYPES.STOP_SESSION: {
      await taskManager.stop();
      return getState();
    }

    case MESSAGE_TYPES.ADD_ALLOWLIST_DOMAIN:
      return handleAddAllowlistDomain(payload?.domain);

    case MESSAGE_TYPES.REMOVE_ALLOWLIST_DOMAIN:
      return handleRemoveAllowlistDomain(payload?.domain);

    case MESSAGE_TYPES.MOCK_PORTAL_READY:
      await appendLog(`Mock portal ready (${payload?.exerciseCount ?? "?"} exercises found).`, "info");
      return getState();

    case MESSAGE_TYPES.PORTAL_SCAN_RESULT:
      // Read-only observation from an allowlisted real portal — logged for
      // user review only, never acted on automatically.
      await appendLog(
        `Scanned ${sender?.tab?.url ?? "a portal page"}: ${payload?.summary ?? "no summary"}`,
        "info"
      );
      return getState();

    default:
      return null;
  }
}
