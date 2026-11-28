// modules/ai-reasoning.js
// Calls the Anthropic API to draft a suggested answer for a classified
// exercise. The suggestion is always returned as data for the caller to
// display — this module never touches a portal's DOM or submits anything;
// task-manager.js is responsible for routing it to the UI for the user to
// read, edit or ignore.

const ANTHROPIC_API_URL = "https://api.anthropic.com/v1/messages";
const DEFAULT_MODEL = "claude-haiku-5-5";
const MAX_TOKENS = 200;

const SYSTEM_PROMPT =
  "You are an English-learning assistant helping a student review a practice " +
  "exercise. Give a short, direct suggested answer the student can use as a " +
  "starting point for their own review. Never add commentary or explanation " +
  "unless the exercise itself asks for one.";

function buildPrompt(classification, context) {
  const prompt = context?.prompt ?? "";
  const choices = context?.choices ?? [];

  switch (classification?.type) {
    case "multiple-choice":
      return (
        `Question: ${prompt}\nOptions: ${choices.join(", ")}\n\n` +
        "Reply with only the single best option, exactly as written above."
      );
    case "fill-in-blank":
      return (
        `Sentence with a blank (___): ${prompt}\n\n` +
        "Reply with only the word or short phrase that belongs in the blank."
      );
    case "short-answer":
      return `Prompt: ${prompt}\n\nWrite a brief sample answer (2-3 sentences) as a model response.`;
    default:
      return `Prompt: ${prompt}\n\nSuggest a short answer.`;
  }
}

/**
 * @param {{ type: string, confidence: number }} classification
 * @param {{ prompt?: string, choices?: string[], apiKey?: string, signal?: AbortSignal }} context
 * @returns {Promise<{ suggestion: string|null, reasoning: string|null }>}
 */
export async function generateSuggestion(classification, context) {
  const apiKey = context?.apiKey;
  if (!apiKey) {
    return {
      suggestion: null,
      reasoning: "No AI API key configured — add one in Settings to enable suggestions."
    };
  }

  let response;
  try {
    response = await fetch(ANTHROPIC_API_URL, {
      method: "POST",
      signal: context?.signal,
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        // Anthropic requires this explicit opt-in for requests sent directly
        // from a browser (as opposed to a server) — without it, the API
        // rejects the request with a CORS/auth error before even checking
        // the key. The user's own key never leaves their browser either way.
        "anthropic-dangerous-direct-browser-access": "true"
      },
      body: JSON.stringify({
        model: DEFAULT_MODEL,
        max_tokens: MAX_TOKENS,
        system: SYSTEM_PROMPT,
        messages: [{ role: "user", content: buildPrompt(classification, context) }]
      })
    });
  } catch (error) {
    return { suggestion: null, reasoning: `AI request failed: ${error.message}` };
  }

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    return {
      suggestion: null,
      reasoning: `AI request failed (${response.status}): ${body.slice(0, 200)}`
    };
  }

  const data = await response.json();
  const text = data?.content?.find((block) => block.type === "text")?.text?.trim() ?? null;
  return {
    suggestion: text,
    reasoning: text ? "Suggested by AI for your review — not auto-filled." : "AI returned no suggestion."
  };
}
