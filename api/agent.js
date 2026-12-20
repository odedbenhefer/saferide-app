// Ridi: sorts a parent's sentence into what they want (open a ride, find a ride for a child, ask about their rides).
// It reads only, and never saves or changes anything. The answers are built on the screen from the parent's own data.
import { send, fail, withCors } from '../lib/http.js';
import { userFromRequest, ownRow } from '../lib/auth.js';
import { generate, AiUnavailable } from '../lib/gemini.js';
import { buildAgentInput } from '../lib/agent-prompt.js';
import { buildAgentSchema, readAgentAnswer, cleanPrevious } from '../lib/agent-schema.js';
import { readBoard, buildBoardInput, boardSchema, readSummary } from '../lib/agent-board.js';
import activities from '../data/activities.json' with { type: 'json' };
import areas from '../data/areas.json' with { type: 'json' };

const MAX_TEXT = 300;

const activityName = Object.fromEntries(activities.map((a) => [a.id, a.name]));

function bodyFrom(req) {
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    return body && typeof body === 'object' ? body : {};
  } catch {
    return {};
  }
}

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
  if (me?.role !== 'parent') return fail(res, 403, 'forbidden', 'רידי זמין להורים.');

  // a summary of the board the parent can read: one more call to the model, with the text of the messages only
  if (bodyFrom(req).action === 'summarize_board') {
    const messages = await readBoard(user);
    if (!messages.length) return send(res, 200, { ok: true, summary: null, count: 0 });
    try {
      const input = buildBoardInput(messages, activityName);
      const summary = readSummary(await generate(input, boardSchema)) ?? readSummary(await generate(input, boardSchema));
      if (!summary) return fail(res, 502, 'ai_invalid', 'לא הצלחתי לסכם, נסו שוב.');
      return send(res, 200, { ok: true, summary, count: messages.length });
    } catch (error) {
      if (!(error instanceof AiUnavailable)) throw error;
      console.error(error.message);
      return fail(res, 503, 'ai_unavailable', 'השירות לא זמין כרגע.');
    }
  }

  const text = textFrom(req);
  if (!text || text.length > MAX_TEXT) {
    return fail(res, 400, 'bad_input', `כתבו משפט קצר, עד ${MAX_TEXT} תווים.`);
  }

  const childNames = [...new Set((me.children ?? []).map((child) => child.name).filter((name) => typeof name === 'string'))];
  try {
    const previous = cleanPrevious(bodyFrom(req).previous, { activities, childNames });
    const input = buildAgentInput(text, activities, areas, childNames, previous);
    const schema = buildAgentSchema(activities, areas, childNames);
    const context = { activities, areas, childNames, defaultActivity: me.activity_id };
    // one more try when the model did not return the expected JSON
    const result = readAgentAnswer(await generate(input, schema), context)
      ?? readAgentAnswer(await generate(input, schema), context);
    if (!result) return fail(res, 502, 'ai_invalid', 'לא הצלחתי להבין, נסו לנסח מחדש.');
    // a parent who may not drive cannot open a ride: the screen says so
    if (result.intent === 'create_ride' && !me.can_drive) return send(res, 200, { ok: true, intent: 'create_ride', allowed: false });
    send(res, 200, { ok: true, allowed: true, ...result });
  } catch (error) {
    if (!(error instanceof AiUnavailable)) throw error;
    console.error(error.message);
    fail(res, 503, 'ai_unavailable', 'השירות לא זמין כרגע.');
  }
});
