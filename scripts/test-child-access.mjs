// Feature 29: a child account reads only its own row and writes nothing.
// Run: CHILD_EMAIL=noam@example.com CHILD_PASSWORD=... node scripts/test-child-access.mjs
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from '../js/config.js';

const { CHILD_EMAIL, CHILD_PASSWORD } = process.env;
if (!CHILD_EMAIL || !CHILD_PASSWORD) {
  console.error('set CHILD_EMAIL and CHILD_PASSWORD');
  process.exit(2);
}

const login = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
  method: 'POST',
  headers: { apikey: SUPABASE_PUBLISHABLE_KEY, 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: CHILD_EMAIL, password: CHILD_PASSWORD }),
}).then((r) => r.json());
if (!login.access_token) {
  console.error('sign-in failed');
  process.exit(2);
}

const headers = {
  apikey: SUPABASE_PUBLISHABLE_KEY,
  Authorization: `Bearer ${login.access_token}`,
  'Content-Type': 'application/json',
};
const rest = (path, options = {}) => fetch(`${SUPABASE_URL}/rest/v1/${path}`, { headers, ...options });
const rows = async (path) => (await rest(path)).json();

let failed = 0;
const check = (name, ok) => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`);
  if (!ok) failed += 1;
};

check('token says role=child', login.user.app_metadata?.role === 'child');
const parents = await rows('parents?select=id');
check('reads only its own parents row', parents.length === 1 && parents[0].id === login.user.id);
check('reads no rides', (await rows('rides?select=id')).length === 0);
check('reads no requests', (await rows('join_requests?select=id')).length === 0);
check('phone is not exposed', !(await rest('parents?select=phone')).ok);
const insert = await rest('rides', {
  method: 'POST',
  body: JSON.stringify({ direction: 'to', activity_id: 'basketball', ride_date: '2030-01-07', ride_time: '16:30', driver_id: login.user.id, area_id: 'ramat_aviv', seats_total: 3, seats_free: 3 }),
});
check('cannot insert a ride', !insert.ok);
const update = await rest(`parents?id=eq.${login.user.id}`, { method: 'PATCH', headers: { ...headers, Prefer: 'return=representation' }, body: JSON.stringify({ can_drive: true }) });
check('cannot update its own row', !update.ok || (await update.json()).length === 0);

process.exit(failed ? 1 : 0);
