// modules/exercise-classifier.js
// Phase 2+ will inspect a portal page/DOM snapshot and classify exercise
// type (multiple-choice, fill-in-the-blank, speaking, listening, essay...).
// Phase 1 ships only the interface shape so task-manager.js and the portal
// content scripts have a stable contract to call into later.

/**
 * @param {object} exerciseData raw data captured from a portal page
 * @returns {{ type: string, confidence: number }}
 */
export function classifyExercise(exerciseData) {
  // TODO (Phase 2): implement real classification.
  return { type: "unknown", confidence: 0 };
}
