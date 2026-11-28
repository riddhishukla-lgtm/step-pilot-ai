// modules/exercise-classifier.js
// Classifies an exercise purely from its DOM shape (answer-field tag,
// choice count, blank markers in the prompt) — never from a portal's own
// "kind" label, so this works the same way on an unlabeled real page as it
// does on the mock portal. No network calls; this is local heuristics only.

const BLANK_PATTERN = /_{2,}/;

/**
 * @param {{ prompt?: string, inputTag?: string, choices?: string[] }} exerciseData
 * @returns {{ type: string, confidence: number }}
 */
export function classifyExercise(exerciseData) {
  const { prompt = "", inputTag, choices = [] } = exerciseData || {};

  if (inputTag === "radio" && choices.length >= 2) {
    return { type: "multiple-choice", confidence: 0.95 };
  }
  if (BLANK_PATTERN.test(prompt) && inputTag !== "textarea") {
    return { type: "fill-in-blank", confidence: 0.85 };
  }
  if (inputTag === "textarea") {
    return { type: "short-answer", confidence: 0.7 };
  }
  if (inputTag === "text") {
    return { type: "short-phrase", confidence: 0.5 };
  }
  return { type: "unknown", confidence: 0 };
}
