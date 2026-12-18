// Turns a driver's sentence into the fields of a ride. It reads only, and never saves anything.
import { send, fail, withCors } from '../lib/http.js';
import { userFromRequest, ownRow } from '../lib/auth.js';
import { generate, AiUnavailable } from '../lib/gemini.js';
import { buildInput } from '../lib/ask-prompt.js';
import { buildSchema, readAnswer } from '../lib/ask-schema.js';
import activities from '../data/activities.json' with { type: 'json' };
import areas from '../data/areas.json' with { type: 'json' };

const MAX_TEXT = 300;

function textFrom(req) {
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    return typeof body?.text === 'string' ? body.text.trim() : '';
  } catch {
    return '';
  }
}

export default withCors(async (req, res) => {
  const user = await userFromRequest(req);
  if (!user) return fail(res, 401, 'unauthorized', 'צריך להיכנס מחדש.');
  const me = await ownRow(user);
  if (!me?.can_drive) return fail(res, 403, 'forbidden', 'רק הורה מורשה להסיע יכול לפתוח הסעה.');

  const text = textFrom(req);
  if (!text || text.length > MAX_TEXT) {
    return fail(res, 400, 'bad_input', `כתבו משפט קצר, עד ${MAX_TEXT} תווים.`);
  }

  try {
    const input = buildInput(text, activities, areas);
    const schema = buildSchema(activities, areas);
    const context = { activities, areas, defaultActivity: me.activity_id };
    // one more try when the model did not return the expected JSON
    const result = readAnswer(await generate(input, schema), context)
      ?? readAnswer(await generate(input, schema), context);
    if (!result) return fail(res, 502, 'ai_invalid', 'לא הצלחתי להבין, נסו לנסח מחדש.');
    send(res, 200, { ok: true, ...result });
  } catch (error) {
    if (!(error instanceof AiUnavailable)) throw error;
    console.error(error.message);
    fail(res, 503, 'ai_unavailable', 'השירות לא זמין כרגע.');
  }
});
