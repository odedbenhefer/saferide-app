// One call to the Gemini Interactions API. Provider messages are never returned or logged.
const URL = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const TIMEOUT_MS = 15000;
// the main model gets a short time: when it hangs, the lighter model answers in about a second
const MAIN_TIMEOUT_MS = 6000;

export class AiUnavailable extends Error {}

async function ask(model, input, schema, timeout = TIMEOUT_MS) {
  const started = Date.now();
  const answer = await fetch(URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
    body: JSON.stringify({
      model,
      input,
      store: false, // do not keep the parent's text at the provider
      response_format: { type: 'text', mime_type: 'application/json', schema },
    }),
    signal: AbortSignal.timeout(timeout),
  });
  console.error(`Gemini ${model} status ${answer.status} after ${Date.now() - started} ms`);
  return answer;
}

// The model's text from the steps of the interaction.
export function textOf(interaction) {
  return (interaction?.steps ?? [])
    .filter((step) => step.type === 'model_output')
    .flatMap((step) => step.content ?? [])
    .filter((part) => part.type === 'text')
    .map((part) => part.text)
    .join('');
}

export async function generate(input, schema) {
  if (!process.env.GEMINI_API_KEY) throw new AiUnavailable('missing GEMINI_API_KEY');
  const main = process.env.GEMINI_MODEL || 'gemini-3.8-flash';
  const fallback = process.env.GEMINI_FALLBACK_MODEL || 'gemini-3.5-flash-lite';
  try {
    let answer = await ask(main, input, schema, MAIN_TIMEOUT_MS).catch(() => null);
    if (!answer || answer.status === 429 || answer.status >= 500) answer = await ask(fallback, input, schema);
    if (!answer.ok) throw new AiUnavailable(`Gemini ${answer.status}`);
    return textOf(await answer.json());
  } catch (error) {
    if (error instanceof AiUnavailable) throw error;
    throw new AiUnavailable(`Gemini ${error.name}`);
  }
}
