// popup/popup.js
import { MESSAGE_TYPES, sendToBackground } from "../modules/messaging.js";

const el = {
  enabledToggle: document.getElementById("enabled-toggle"),
  statusDot: document.getElementById("status-dot"),
  statusLabel: document.getElementById("status-label"),
  startExercise: document.getElementById("start-exercise"),
  endExercise: document.getElementById("end-exercise"),
  startBtn: document.getElementById("start-btn"),
  pauseBtn: document.getElementById("pause-btn"),
  stopBtn: document.getElementById("stop-btn"),
  openPortalBtn: document.getElementById("open-portal-btn"),
  progressLabel: document.getElementById("progress-label"),
  progressFill: document.getElementById("progress-fill"),
  activityLog: document.getElementById("activity-log"),
  backgroundProcessing: document.getElementById("background-processing"),
  openOptions: document.getElementById("open-options")
};

// Keep a long-lived port open so the background worker knows whether the
// popup is visible — it uses this for the "background processing" preference.
chrome.runtime.connect({ name: "popup" });

function statusMeta(status) {
  switch (status) {
    case "running": return { label: "Running", cls: "status-running" };
    case "paused": return { label: "Paused", cls: "status-paused" };
    case "stopped": return { label: "Stopped", cls: "status-stopped" };
    case "error": return { label: "Error", cls: "status-error" };
    default: return { label: "Idle", cls: "status-idle" };
  }
}

function formatTime(ts) {
  return new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

function render(state) {
  el.enabledToggle.checked = state.enabled;
  el.startExercise.value = state.startExercise;
  el.endExercise.value = state.endExercise;
  el.backgroundProcessing.checked = state.backgroundProcessing;

  const meta = statusMeta(state.sessionStatus);
  el.statusDot.className = `status-dot ${meta.cls}`;
  el.statusLabel.textContent = state.currentExercise
    ? `${meta.label} — exercise ${state.currentExercise}`
    : meta.label;

  const { completed, total } = state.progress;
  el.progressLabel.textContent = `${completed} / ${total}`;
  el.progressFill.style.width = total > 0 ? `${(completed / total) * 100}%` : "0%";

  const running = state.sessionStatus === "running";
  const paused = state.sessionStatus === "paused";
  el.startBtn.disabled = !state.enabled || running || paused;
  el.pauseBtn.disabled = !running && !paused;
  el.pauseBtn.textContent = paused ? "Resume" : "Pause";
  el.stopBtn.disabled = !running && !paused;

  el.activityLog.innerHTML = "";
  for (const entry of state.log.slice(-50).reverse()) {
    const row = document.createElement("div");
    row.className = `log-entry level-${entry.level}`;
    row.innerHTML = `<span class="log-time">${formatTime(entry.timestamp)}</span><span>${entry.message}</span>`;
    el.activityLog.appendChild(row);
  }
}

async function refresh() {
  const state = await sendToBackground(MESSAGE_TYPES.GET_STATE);
  if (state) render(state);
}

chrome.runtime.onMessage.addListener((message) => {
  if (message?.type === MESSAGE_TYPES.STATE_UPDATED) {
    render(message.payload);
  }
});

el.enabledToggle.addEventListener("change", async () => {
  await sendToBackground(MESSAGE_TYPES.SET_ENABLED, { enabled: el.enabledToggle.checked });
  refresh();
});

el.startExercise.addEventListener("change", async () => {
  await sendToBackground(MESSAGE_TYPES.UPDATE_SETTINGS, {
    startExercise: Number(el.startExercise.value) || 1
  });
});

el.endExercise.addEventListener("change", async () => {
  await sendToBackground(MESSAGE_TYPES.UPDATE_SETTINGS, {
    endExercise: Number(el.endExercise.value) || 1
  });
});

el.backgroundProcessing.addEventListener("change", async () => {
  await sendToBackground(MESSAGE_TYPES.UPDATE_SETTINGS, {
    backgroundProcessing: el.backgroundProcessing.checked
  });
});

el.startBtn.addEventListener("click", async () => {
  await sendToBackground(MESSAGE_TYPES.START_SESSION);
  refresh();
});

el.pauseBtn.addEventListener("click", async () => {
  await sendToBackground(MESSAGE_TYPES.PAUSE_SESSION);
  refresh();
});

el.stopBtn.addEventListener("click", async () => {
  await sendToBackground(MESSAGE_TYPES.STOP_SESSION);
  refresh();
});

el.openPortalBtn.addEventListener("click", async () => {
  await sendToBackground(MESSAGE_TYPES.OPEN_MOCK_PORTAL);
});

el.openOptions.addEventListener("click", (event) => {
  event.preventDefault();
  chrome.runtime.openOptionsPage();
});

refresh();
// Poll as a fallback in case a STATE_UPDATED broadcast is missed while the
// popup was briefly closed/reopened.
setInterval(refresh, 1000);
