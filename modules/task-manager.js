// modules/task-manager.js
// Drives the local demo session: steps through the configured exercise
// range on the mock portal tab, one at a time, with real pause/stop
// control. This is the "background task management" seam — future phases
// plug real portal automation, classification and AI reasoning in here
// without touching the popup/background messaging plumbing.

import { getState, setState, appendLog } from "./storage.js";

const STEP_DELAY_MS = 1200;
const INTERRUPT_POLL_MS = 100;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class TaskManager {
  constructor({ onStateChange }) {
    this.onStateChange = onStateChange || (() => {});
    this._running = false;
    this._paused = false;
    this._stopRequested = false;
    this._mockPortalTabId = null;
  }

  setMockPortalTab(tabId) {
    this._mockPortalTabId = tabId;
  }

  isRunning() {
    return this._running;
  }

  async start() {
    if (this._running) return;
    const state = await getState();

    if (!state.enabled) {
      await appendLog("Cannot start: extension is turned OFF.", "warn");
      await this._emit();
      return;
    }
    if (!this._mockPortalTabId) {
      await appendLog("Cannot start: open the mock portal first.", "warn");
      await this._emit();
      return;
    }
    if (state.endExercise < state.startExercise) {
      await appendLog("Cannot start: end exercise is before start exercise.", "warn");
      await this._emit();
      return;
    }

    this._running = true;
    this._paused = false;
    this._stopRequested = false;

    const total = state.endExercise - state.startExercise + 1;
    await setState({ sessionStatus: "running", progress: { completed: 0, total } });
    await appendLog(`Session started: exercises ${state.startExercise}-${state.endExercise}.`, "info");
    await this._emit();

    this._runLoop(state.startExercise, state.endExercise).catch(async (error) => {
      console.error("[STEP Pilot] task loop error:", error);
      await setState({ sessionStatus: "error" });
      await appendLog(`Session error: ${error.message}`, "error");
      this._running = false;
      await this._emit();
    });
  }

  async pause() {
    if (!this._running) return;
    this._paused = true;
    await setState({ sessionStatus: "paused" });
    await appendLog("Session paused.", "info");
    await this._emit();
  }

  async resume() {
    if (!this._running || !this._paused) return;
    this._paused = false;
    await setState({ sessionStatus: "running" });
    await appendLog("Session resumed.", "info");
    await this._emit();
  }

  async stop() {
    if (!this._running) {
      await setState({ sessionStatus: "idle", currentExercise: null });
      await this._emit();
      return;
    }
    this._stopRequested = true;
    this._paused = false;
  }

  // Polls in small increments instead of one long sleep, so pause()/stop()
  // (which just flip flags) take effect within ~100ms instead of waiting
  // out the rest of the current exercise's delay.
  async _interruptibleWait(ms) {
    const deadline = Date.now() + ms;
    while (Date.now() < deadline) {
      if (this._stopRequested) return "stopped";
      if (this._paused) return "paused";
      await sleep(Math.min(INTERRUPT_POLL_MS, deadline - Date.now()));
    }
    return "done";
  }

  async _runLoop(start, end) {
    let exerciseNumber = start;
    while (exerciseNumber <= end) {
      while (this._paused && !this._stopRequested) {
        await sleep(250);
      }
      if (this._stopRequested) break;

      await setState({ currentExercise: exerciseNumber });
      await appendLog(`Working on exercise ${exerciseNumber}...`, "info");
      await this._emit();

      await this._dispatchToMockPortal(exerciseNumber);
      const outcome = await this._interruptibleWait(STEP_DELAY_MS);
      if (outcome === "stopped") break;
      if (outcome === "paused") {
        // Don't mark this exercise reviewed — re-attempt it once resumed,
        // so Pause can't silently drop a step that was never finished.
        continue;
      }

      const state = await getState();
      const completed = exerciseNumber - start + 1;
      await setState({ progress: { completed, total: state.progress.total } });
      await appendLog(`Exercise ${exerciseNumber} reviewed.`, "success");
      await this._emit();
      exerciseNumber += 1;
    }

    this._running = false;
    if (this._stopRequested) {
      await setState({ sessionStatus: "stopped", currentExercise: null });
      await appendLog("Session stopped.", "info");
    } else {
      await setState({ sessionStatus: "idle", currentExercise: null });
      await appendLog("Session complete.", "success");
    }
    this._stopRequested = false;
    await this._emit();
  }

  async _dispatchToMockPortal(exerciseNumber) {
    if (!this._mockPortalTabId) return;
    try {
      await chrome.tabs.sendMessage(this._mockPortalTabId, {
        type: "LOAD_EXERCISE",
        payload: { exerciseNumber }
      });
    } catch (error) {
      await appendLog("Mock portal tab is not responding (was it closed?).", "warn");
    }
  }

  async _emit() {
    const state = await getState();
    this.onStateChange(state);
  }
}
