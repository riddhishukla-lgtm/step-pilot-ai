// content/portal-reader-content.js
// Dynamically registered (per allowlisted domain) by the background service
// worker via chrome.scripting.registerContentScripts. STRICTLY READ-ONLY on
// every allowlisted domain: it only observes the page. It never fills in
// fields, clicks anything, or submits answers on a real site.
//
// Every allowlisted domain gets the original minimal scan (field/heading
// counts, logged for the user to see). Domains listed in ENHANCED_AI_DOMAINS
// additionally get a floating, read-only assistant overlay that detects
// likely exercises on the page and, only when the user clicks "Get AI
// suggestion" on one, asks the background for a classification + AI-drafted
// suggestion to display in the overlay. Nothing is ever written back into
// the page's own fields.
//
// Because this project has no way to browse english.steptest.in directly,
// exercise detection here is generic DOM heuristics (same spirit as
// modules/exercise-classifier.js), not selectors tuned to that site's
// actual markup. It may need adjusting once tried against the real page.

const ENHANCED_AI_DOMAINS = ["english.steptest.in"];
const MAX_EXERCISES = 20;

function isEnhancedDomain() {
  return ENHANCED_AI_DOMAINS.includes(location.hostname);
}

// ---------- basic scan (every allowlisted domain) ----------

function scanPageForExercises() {
  const textInputs = document.querySelectorAll('input[type="text"], textarea');
  const radios = document.querySelectorAll('input[type="radio"]');
  const checkboxes = document.querySelectorAll('input[type="checkbox"]');
  const headings = document.querySelectorAll("h1, h2, h3");

  return {
    textFields: textInputs.length,
    choiceFields: radios.length + checkboxes.length,
    headings: headings.length,
    title: document.title
  };
}

function summarizeScan(scan) {
  return `"${scan.title}" — ${scan.textFields} text field(s), ${scan.choiceFields} choice field(s), ${scan.headings} heading(s).`;
}

function reportBasicScan() {
  const scan = scanPageForExercises();
  chrome.runtime.sendMessage({
    type: "PORTAL_SCAN_RESULT",
    payload: { summary: summarizeScan(scan), scan }
  });
}

// ---------- enhanced exercise detection (ENHANCED_AI_DOMAINS only) ----------

function cleanText(text) {
  return (text || "").replace(/\s+/g, " ").trim();
}

function ownTextOf(container) {
  const clone = container.cloneNode(true);
  clone
    .querySelectorAll(
      'input, textarea, select, button, script, style, audio, video, ' +
        '[class*="transcript" i], [id*="transcript" i], [class*="caption" i]'
    )
    .forEach((el) => el.remove());
  return cleanText(clone.textContent);
}

// Walks up from an answer field to find the nearest ancestor with enough
// of its own text to plausibly be the exercise's prompt/question.
function findPromptText(fromEl) {
  let node = fromEl;
  for (let i = 0; i < 5 && node; i++) {
    node = node.parentElement;
    if (!node) break;
    const text = ownTextOf(node);
    if (text && text.length > 8) return text;
  }
  return "";
}

function labelTextFor(input) {
  if (input.labels && input.labels.length) return cleanText(input.labels[0].textContent);
  const wrappingLabel = input.closest("label");
  if (wrappingLabel) return cleanText(wrappingLabel.textContent);
  return "";
}

// claimedInputs holds answer fields detectListeningExercises has already
// attributed to a listening exercise, so the same field (typically a
// textarea right under the audio player) doesn't also get reported here
// as a second, duplicate "text" exercise.
function detectTextExercises(limit, claimedInputs) {
  const found = [];
  for (const input of document.querySelectorAll('textarea, input[type="text"]')) {
    if (found.length >= limit) break;
    if (claimedInputs?.has(input)) continue;
    const prompt = findPromptText(input);
    if (!prompt) continue;
    found.push({
      kind: "text",
      prompt,
      inputTag: input.tagName.toLowerCase() === "textarea" ? "textarea" : "text",
      choices: []
    });
  }
  return found;
}

function detectChoiceExercises(limit) {
  const found = [];
  const seenNames = new Set();
  for (const radio of document.querySelectorAll('input[type="radio"], input[type="checkbox"]')) {
    if (found.length >= limit) break;
    const name = radio.name;
    if (!name || seenNames.has(name)) continue;
    seenNames.add(name);

    let group;
    try {
      group = document.querySelectorAll(`input[name="${CSS.escape(name)}"]`);
    } catch (error) {
      continue;
    }
    if (group.length < 2) continue;

    const choices = [...group].map(labelTextFor).filter(Boolean);
    if (choices.length < 2) continue;
    const prompt = findPromptText(group[0]);
    if (!prompt) continue;
    found.push({ kind: "choice", prompt, inputTag: "radio", choices });
  }
  return found;
}

// Looks for a transcript the page already exposes — parsed <track> cues
// first, then a nearby element that looks like a transcript/caption block
// (visible or not; reading hidden text is still just reading, not acting).
function extractTranscriptDescriptor(media) {
  try {
    const track = media.querySelector('track[kind="captions"], track[kind="subtitles"]');
    if (track?.track?.cues?.length) {
      return { cues: [...track.track.cues].map((cue) => cue.text) };
    }
  } catch (error) {
    // Track not loaded yet, or cue access blocked — fall through to the DOM search.
  }

  const container = media.closest("div, section, article") || media.parentElement;
  const transcriptEl = container?.querySelector(
    '[class*="transcript" i], [id*="transcript" i], [class*="caption" i]'
  );
  return transcriptEl ? { rawText: transcriptEl.textContent } : null;
}

function detectListeningExercises(limit, claimedInputs) {
  const found = [];
  for (const media of document.querySelectorAll("audio, video")) {
    if (found.length >= limit) break;

    const container = media.closest("div, section, article") || media.parentElement;
    const answerField = container?.querySelector('textarea, input[type="text"]');
    if (answerField) claimedInputs?.add(answerField);

    found.push({
      kind: "listening",
      prompt: findPromptText(media) || "Listening exercise",
      inputTag: "textarea",
      choices: [],
      transcriptDescriptor: extractTranscriptDescriptor(media)
    });
  }
  return found;
}

function detectExercises() {
  const claimedInputs = new Set();
  // Listening exercises run first so their answer field is claimed before
  // the generic text-exercise scan would otherwise double-count it.
  const listening = detectListeningExercises(MAX_EXERCISES, claimedInputs);
  const choice = detectChoiceExercises(MAX_EXERCISES);
  const text = detectTextExercises(MAX_EXERCISES, claimedInputs);
  return [...choice, ...text, ...listening].slice(0, MAX_EXERCISES);
}

// ---------- overlay UI (shadow DOM, isolated from the page's own styles) ----------

let shadowRoot = null;
let exercises = [];

function truncate(text, max) {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

function ensureOverlay() {
  if (shadowRoot) return shadowRoot;

  const host = document.createElement("div");
  host.id = "step-pilot-overlay-host";
  Object.assign(host.style, {
    position: "fixed",
    bottom: "16px",
    right: "16px",
    zIndex: "2147483647",
    fontFamily: "system-ui, -apple-system, sans-serif"
  });
  document.documentElement.appendChild(host);

  shadowRoot = host.attachShadow({ mode: "open" });
  shadowRoot.innerHTML = `
    <style>
      .panel { width: 320px; max-height: 70vh; display: flex; flex-direction: column;
        background: #171a21; color: #e6e8eb; border: 1px solid #2a2f3a; border-radius: 10px;
        box-shadow: 0 8px 24px rgba(0,0,0,0.45); overflow: hidden; font-size: 12px; }
      .panel.collapsed .panel-body, .panel.collapsed .panel-footer { display: none; }
      .panel-header { display: flex; align-items: center; justify-content: space-between;
        padding: 10px 12px; background: #1f232c; border-bottom: 1px solid #2a2f3a;
        font-size: 12px; font-weight: 600; cursor: pointer; }
      .panel-body { overflow-y: auto; padding: 8px; display: flex; flex-direction: column; gap: 8px; }
      .panel-footer { padding: 8px 12px; border-top: 1px solid #2a2f3a; }
      .ex-card { background: #1f232c; border: 1px solid #2a2f3a; border-radius: 8px; padding: 8px 10px; }
      .ex-kind { font-size: 10px; text-transform: uppercase; letter-spacing: 0.04em; color: #8b92a0; }
      .ex-prompt { margin: 4px 0 6px; line-height: 1.4; }
      .ex-btn { background: #6366f1; border: none; color: white; border-radius: 6px;
        padding: 4px 8px; font-size: 11px; cursor: pointer; }
      .ex-btn:disabled { opacity: 0.5; cursor: default; }
      .ex-suggestion { margin-top: 6px; padding: 6px 8px; background: rgba(167, 139, 250, 0.12);
        border: 1px solid #a78bfa; border-radius: 6px; line-height: 1.4; }
      .empty { color: #8b92a0; padding: 8px; }
      .rescan-btn { width: 100%; background: #1f232c; border: 1px solid #2a2f3a; color: #8b92a0;
        border-radius: 6px; padding: 6px; font-size: 11px; cursor: pointer; }
    </style>
    <div class="panel" id="panel">
      <div class="panel-header" id="panel-toggle">
        <span>STEP Pilot AI — read-only assistant</span>
        <span id="collapse-icon">—</span>
      </div>
      <div class="panel-body" id="panel-body"></div>
      <div class="panel-footer">
        <button class="rescan-btn" id="rescan-btn">Rescan page</button>
      </div>
    </div>
  `;

  shadowRoot.querySelector("#panel-toggle").addEventListener("click", () => {
    shadowRoot.querySelector("#panel").classList.toggle("collapsed");
  });
  shadowRoot.querySelector("#rescan-btn").addEventListener("click", runScan);

  return shadowRoot;
}

function renderOverlay() {
  const root = ensureOverlay();
  const body = root.querySelector("#panel-body");
  body.innerHTML = "";

  if (exercises.length === 0) {
    body.innerHTML = `<div class="empty">No exercises detected yet. If the page loads content dynamically, wait for it to finish and click "Rescan page".</div>`;
    return;
  }

  exercises.forEach((exercise, index) => {
    const kindLabel = { text: "Text", choice: "Choice", listening: "Listening" }[exercise.kind] ?? "Exercise";
    const card = document.createElement("div");
    card.className = "ex-card";
    card.innerHTML = `
      <div class="ex-kind">${kindLabel} exercise ${index + 1}</div>
      <div class="ex-prompt">${escapeHtml(truncate(exercise.prompt, 160))}</div>
      <button class="ex-btn">Get AI suggestion</button>
      <div class="ex-suggestion" hidden></div>
    `;
    const button = card.querySelector(".ex-btn");
    const suggestionBox = card.querySelector(".ex-suggestion");
    button.addEventListener("click", () => analyzeExercise(index, button, suggestionBox));
    body.appendChild(card);
  });
}

async function analyzeExercise(index, button, suggestionBox) {
  const exercise = exercises[index];
  button.disabled = true;
  button.textContent = "Thinking...";

  try {
    const response = await chrome.runtime.sendMessage({
      type: "ANALYZE_EXERCISE",
      payload: {
        prompt: exercise.prompt,
        inputTag: exercise.inputTag,
        choices: exercise.choices,
        transcriptDescriptor: exercise.transcriptDescriptor || null
      }
    });

    suggestionBox.hidden = false;
    if (response?.suggestion) {
      const transcriptNote = response.transcript
        ? `<br/><em>Transcript used: ${escapeHtml(truncate(response.transcript, 200))}</em>`
        : "";
      suggestionBox.innerHTML = `<strong>${escapeHtml(response.classification)}</strong><br/>${escapeHtml(
        response.suggestion
      )}${transcriptNote}`;
    } else {
      suggestionBox.textContent = response?.reasoning || "No suggestion available.";
    }
  } catch (error) {
    suggestionBox.hidden = false;
    suggestionBox.textContent = "Could not reach the extension background worker.";
  } finally {
    button.disabled = false;
    button.textContent = "Get AI suggestion";
  }
}

function runScan() {
  exercises = detectExercises();
  renderOverlay();
}

// ---------- bootstrap ----------

function init() {
  reportBasicScan(); // every allowlisted domain gets this, as before
  if (isEnhancedDomain()) {
    runScan();
  }
}

if (document.readyState === "complete") {
  init();
} else {
  window.addEventListener("load", init, { once: true });
}
