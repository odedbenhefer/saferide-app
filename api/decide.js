// M1: proves that the function reaches Supabase with the secret key. Returns counts only, never row data.
// Replaced by approve / reject in M6.
import { send, withCors } from '../lib/http.js';
import { rest } from '../lib/rest.js';

const NOBODY = '00000000-0000-0000-0000-000000000000';

export default withCors(async (req, res) => {
  const rows = await rest('parents?select=id&limit=1');
  // a conditional update whose condition does not hold must return an empty list, not an error
  const none = await rest(`rides?id=eq.${NOBODY}&seats_free=gt.0`, { method: 'PATCH', body: { seats_free: 0 } });
  send(res, 200, { ok: true, testRowRead: rows.length === 1, conditionalUpdateEmpty: none.length === 0 });
});
