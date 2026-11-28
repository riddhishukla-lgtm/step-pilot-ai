// content/mock-portal-content.js
// Bridges the background service worker and the mock portal page script.
// Content scripts run in an isolated JS world, so the bridge to the page's
// own script (mock-portal.js) is window CustomEvents, not direct calls.
// Plain classic script (no ES module import/export) — keep message type
// strings in sync with modules/messaging.js.
//
// The DOM itself IS shared across worlds, though, so this script reads
// exercise data straight off the page without needing mock-portal.js's help.

window.addEventListener("step-pilot-mock-portal-ready", (event) => {
  chrome.runtime.sendMessage({
    type: "MOCK_PORTAL_READY",
    payload: { exerciseCount: event.detail?.exerciseCount ?? null }
  });
});

// Reads an exercise's prompt text and answer-field shape off the DOM, for
// the background's classifier — no reliance on the page script's own data,
// so classification is genuinely inferred from structure, not just handed
// the answer.
function scrapeExercise(exerciseNumber) {
  const card = document.getElementById(`exercise-${exerciseNumber}`);
  if (!card) return null;

  const prompt = card.querySelector(".exercise-prompt")?.textContent?.trim() ?? "";
  const radios = card.querySelectorAll('input[type="radio"]');
  const textarea = card.querySelector("textarea");

  let inputTag = "text";
  let choices = [];
  if (radios.length > 0) {
    inputTag = "radio";
    choices = [...radios].map((radio) => radio.value);
  } else if (textarea) {
    inputTag = "textarea";
  }

  return { exerciseNumber, prompt, inputTag, choices };
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "LOAD_EXERCISE") {
    const { exerciseNumber } = message.payload;
    window.dispatchEvent(
      new CustomEvent("step-pilot-load-exercise", { detail: { exerciseNumber } })
    );
    sendResponse({ ok: true, exercise: scrapeExercise(exerciseNumber) });
    return;
  }

  if (message?.type === "SHOW_SUGGESTION") {
    window.dispatchEvent(
      new CustomEvent("step-pilot-show-suggestion", { detail: message.payload })
    );
    sendResponse({ ok: true });
  }
});
