// modules/ai-reasoning.js
// Phase 3+ will call an AI provider to reason about a classified exercise
// and draft an answer/explanation for user review. No AI API is wired up
// in Phase 1 — this file only reserves the interface.

/**
 * @param {{ type: string, confidence: number }} classification
 * @param {object} context exercise text, prompt, portal metadata, etc.
 * @returns {Promise<{ suggestion: string|null, reasoning: string|null }>}
 */
export async function generateSuggestion(classification, context) {
  // TODO (Phase 3): integrate an AI provider. Never auto-submit the result;
  // the UI must always route suggestions through user review.
  return { suggestion: null, reasoning: null };
}
