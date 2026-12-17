// PostgREST calls with the secret key. Server only. The new sb_secret_ key goes in the apikey header alone.
export async function rest(path, { method = 'GET', body } = {}) {
  const { SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env;
  if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) throw new Error('missing Supabase environment variables');
  const answer = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: SUPABASE_SECRET_KEY,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!answer.ok) throw new Error(`PostgREST ${answer.status}`);
  return answer.json();
}
