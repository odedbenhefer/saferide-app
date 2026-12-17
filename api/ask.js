// M1: a fixed answer that proves the chain. Replaced by the AI extraction in M3.
import { send, withCors } from '../lib/http.js';
import { todayInJerusalem } from '../shared/dates.js';
import areas from '../data/areas.json' with { type: 'json' };

export default withCors(async (req, res) => {
  send(res, 200, { ok: true, message: 'api/ask עובדת', today: todayInJerusalem(), areas: areas.length });
});
