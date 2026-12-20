// Checks the user's token against Supabase Auth and reads the user's own row under RLS.
const headers = (token) => ({ apikey: process.env.SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${token}` });

// The signed-in user as { id, token }, or null.
export async function userFromRequest(req) {
  const token = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1];
  if (!token) return null;
  const answer = await fetch(`${process.env.SUPABASE_URL}/auth/v1/user`, { headers: headers(token) });
  if (!answer.ok) return null;
  const user = await answer.json();
  return user?.id ? { id: user.id, token } : null;
}

export async function ownRow(user) {
  const query = `parents?id=eq.${user.id}&select=activity_id,role,can_drive,children`;
  const answer = await fetch(`${process.env.SUPABASE_URL}/rest/v1/${query}`, { headers: headers(user.token) });
  if (!answer.ok) throw new Error(`PostgREST ${answer.status}`);
  return (await answer.json())[0] ?? null;
}
