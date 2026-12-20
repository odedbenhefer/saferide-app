// Sends the sentences of ai-tests.md to the deployed api/ask and prints the success rate.
// Run: DRIVER_EMAIL=dana@example.com DRIVER_PASSWORD=... node scripts/run-ai-tests.mjs
import { readFile } from 'node:fs/promises';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, API_BASE } from '../js/config.js';
import { weekdayOf } from '../shared/dates.js';

const { DRIVER_EMAIL, DRIVER_PASSWORD, SITE_ORIGIN = 'https://odedbenhefer.github.io' } = process.env;
if (!DRIVER_EMAIL || !DRIVER_PASSWORD) {
  console.error('set DRIVER_EMAIL and DRIVER_PASSWORD');
  process.exit(2);
}

const login = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
  method: 'POST',
  headers: { apikey: SUPABASE_PUBLISHABLE_KEY, 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: DRIVER_EMAIL, password: DRIVER_PASSWORD }),
}).then((r) => r.json());
if (!login.access_token) {
  console.error('sign-in failed');
  process.exit(2);
}

const file = await readFile(new URL('../ai-tests.md', import.meta.url), 'utf8');
// ai-tests.md holds several json blocks: the cases are the one that is an array
const blocks = [...file.matchAll(/```json\r?\n([\s\S]*?)```/g)].map((m) => JSON.parse(m[1]));
const cases = blocks.find(Array.isArray);
if (!cases) throw new Error('no array of cases in ai-tests.md');
let passed = 0;

for (const [index, { text, expect }] of cases.entries()) {
  const answer = await fetch(`${API_BASE}/api/ask`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: SITE_ORIGIN, Authorization: `Bearer ${login.access_token}` },
    body: JSON.stringify({ text }),
  }).then((r) => r.json());
  const got = answer.ok ? { ...answer.data, weekday: answer.data.date ? weekdayOf(answer.data.date) : null } : {};
  const wrong = Object.keys(expect).filter((key) => got[key] !== expect[key]);
  if (answer.ok && wrong.length === 0) passed += 1;
  console.log(`${index + 1}. ${wrong.length === 0 && answer.ok ? 'PASS' : `FAIL ${answer.ok ? wrong.map((k) => `${k}=${got[k]}`).join(' ') : answer.code}`}`);
  await new Promise((done) => setTimeout(done, 7000)); // stay under the free tier rate limit
}

const rate = Math.round((passed / cases.length) * 100);
console.log(`${passed}/${cases.length} (${rate}%)`);
process.exit(rate >= 95 ? 0 : 1);
