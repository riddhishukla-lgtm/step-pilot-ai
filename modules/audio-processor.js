// modules/audio-processor.js
// Reserved for future listening/speaking exercise support (e.g. transcribing
// portal audio prompts for learning assistance). Explicitly out of scope for
// Phase 1 and must never be used to impersonate the user's voice or submit
// spoken answers automatically — any future implementation stays
// assistive/read-only, surfaced for user review like the rest of the app.

/**
 * @param {ArrayBuffer} audioBuffer
 * @returns {Promise<{ transcript: string|null }>}
 */
export async function processAudio(audioBuffer) {
  // TODO (future phase): transcription/analysis for learning assistance only.
  return { transcript: null };
}
