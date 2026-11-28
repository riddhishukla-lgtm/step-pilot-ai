// content/portal-reader-content.js
// Dynamically registered (per allowlisted domain) by the background service
// worker via chrome.scripting.registerContentScripts. STRICTLY READ-ONLY:
// it only observes the page to help the learner and surface a summary for
// their own review. It must never fill in fields, click buttons, or submit
// anything on a real site. Plain classic script, no imports.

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

function summarize(scan) {
  return `"${scan.title}" — ${scan.textFields} text field(s), ${scan.choiceFields} choice field(s), ${scan.headings} heading(s).`;
}

function reportScan() {
  const scan = scanPageForExercises();
  chrome.runtime.sendMessage({
    type: "PORTAL_SCAN_RESULT",
    payload: { summary: summarize(scan), scan }
  });
}

if (document.readyState === "complete") {
  reportScan();
} else {
  window.addEventListener("load", reportScan, { once: true });
}
