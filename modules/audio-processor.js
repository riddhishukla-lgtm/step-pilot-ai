// modules/audio-processor.js
// Listening-exercise support for real portals: cleans up transcript/caption
// text that a page already exposes (e.g. a <track kind="captions"> cue list,
// or a hidden "show transcript" block) so it can feed the same
// classifier/AI-reasoning pipeline as a text exercise.
//
// This deliberately does NOT do speech-to-text on raw audio — there's no
// transcription API configured in this project, and faking one would be
// dishonest. If a page has no transcript text anywhere in its DOM, the
// honest answer is "no transcript available", not a fabricated guess. This
// also never touches voice synthesis — listening support only ever reads,
// it never produces or submits spoken answers.

const WEBVTT_TIMESTAMP_LINE = /^\d{2}:\d{2}:\d{2}[.,]\d{3}\s*-->.*$/;
const WEBVTT_CUE_NUMBER_LINE = /^\d+$/;

/**
 * @param {{ rawText?: string|null, cues?: string[] }} descriptor
 * @returns {Promise<{ transcript: string|null }>}
 */
export async function processAudio(descriptor) {
  if (descriptor?.cues?.length) {
    return { transcript: descriptor.cues.join(" ").replace(/\s+/g, " ").trim() };
  }

  if (descriptor?.rawText) {
    const cleaned = descriptor.rawText
      .split(/\r?\n/)
      .filter((line) => {
        const trimmed = line.trim();
        if (!trimmed || trimmed === "WEBVTT") return false;
        if (WEBVTT_CUE_NUMBER_LINE.test(trimmed)) return false;
        if (WEBVTT_TIMESTAMP_LINE.test(trimmed)) return false;
        return true;
      })
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
    return { transcript: cleaned || null };
  }

  return { transcript: null };
}
