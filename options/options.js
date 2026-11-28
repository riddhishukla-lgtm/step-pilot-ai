// options/options.js
import { MESSAGE_TYPES, sendToBackground } from "../modules/messaging.js";
import { isValidDomain, normalizeDomain, domainToOrigins } from "../modules/domain-allowlist.js";

const domainInput = document.getElementById("domain-input");
const addBtn = document.getElementById("add-domain-btn");
const quickAddSteptestBtn = document.getElementById("quick-add-steptest-btn");
const addError = document.getElementById("add-error");
const domainList = document.getElementById("domain-list");

const apiKeyInput = document.getElementById("api-key-input");
const saveKeyBtn = document.getElementById("save-key-btn");
const clearKeyBtn = document.getElementById("clear-key-btn");
const apiKeyStatus = document.getElementById("api-key-status");

function renderList(allowlist) {
  domainList.innerHTML = "";
  if (!allowlist || allowlist.length === 0) {
    const empty = document.createElement("li");
    empty.className = "empty-state";
    empty.textContent = "No domains allowed yet.";
    domainList.appendChild(empty);
    return;
  }

  for (const entry of allowlist) {
    const item = document.createElement("li");
    const label = document.createElement("span");
    label.textContent = entry.domain;

    const removeBtn = document.createElement("button");
    removeBtn.className = "remove-btn";
    removeBtn.textContent = "Remove";
    removeBtn.addEventListener("click", async () => {
      const result = await sendToBackground(MESSAGE_TYPES.REMOVE_ALLOWLIST_DOMAIN, {
        domain: entry.domain
      });
      if (result?.allowlist) renderList(result.allowlist);
    });

    item.append(label, removeBtn);
    domainList.appendChild(item);
  }
}

function renderKeyStatus(apiKey) {
  apiKeyStatus.textContent = apiKey
    ? `Key saved (ends in ...${apiKey.slice(-4)}).`
    : "No key saved.";
}

async function loadState() {
  const state = await sendToBackground(MESSAGE_TYPES.GET_STATE);
  renderList(state?.allowlist ?? []);
  renderKeyStatus(state?.aiApiKey ?? "");
}

// chrome.permissions.request() must run in a context that currently has an
// active user gesture — it does NOT survive being relayed through a
// chrome.runtime.sendMessage hop into the background service worker. So the
// request happens right here, synchronously within this click handler, and
// only the already-granted domain is sent to the background afterward.
async function addDomain(rawDomain) {
  addError.textContent = "";
  const domain = normalizeDomain(rawDomain || "");
  if (!domain) return;

  if (!isValidDomain(domain)) {
    addError.textContent = "Enter a valid domain, e.g. example.com";
    return;
  }

  let granted;
  try {
    granted = await chrome.permissions.request({ origins: domainToOrigins(domain) });
  } catch (error) {
    addError.textContent = `Permission request failed: ${error.message}`;
    return;
  }
  if (!granted) {
    addError.textContent = "Permission denied for that domain.";
    return;
  }

  const result = await sendToBackground(MESSAGE_TYPES.ADD_ALLOWLIST_DOMAIN, { domain });
  if (!result?.ok) {
    addError.textContent = result?.error || "Could not reach the extension background worker.";
    return;
  }
  domainInput.value = "";
  renderList(result.allowlist);
}

addBtn.addEventListener("click", () => addDomain(domainInput.value.trim()));

quickAddSteptestBtn.addEventListener("click", () => addDomain("english.steptest.in"));

domainInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") addBtn.click();
});

saveKeyBtn.addEventListener("click", async () => {
  const apiKey = apiKeyInput.value.trim();
  if (!apiKey) return;
  await sendToBackground(MESSAGE_TYPES.UPDATE_SETTINGS, { aiApiKey: apiKey });
  apiKeyInput.value = "";
  renderKeyStatus(apiKey);
});

clearKeyBtn.addEventListener("click", async () => {
  await sendToBackground(MESSAGE_TYPES.UPDATE_SETTINGS, { aiApiKey: "" });
  renderKeyStatus("");
});

apiKeyInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") saveKeyBtn.click();
});

loadState();
