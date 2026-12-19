// Signed addresses of profile photos (M7), made with the secret key. Server only.
// The child's screen shows the driver's photo without ever learning the driver's id.
export async function signAvatars(ids) {
  const { SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env;
  const list = [...new Set(ids)];
  if (!list.length || !SUPABASE_URL || !SUPABASE_SECRET_KEY) return new Map();
  try {
    const answer = await fetch(`${SUPABASE_URL}/storage/v1/object/sign/avatars`, {
      method: 'POST',
      headers: { apikey: SUPABASE_SECRET_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ expiresIn: 3600, paths: list.map((id) => `${id}.jpg`) }),
    });
    if (!answer.ok) return new Map();
    const rows = await answer.json();
    return new Map(rows.filter((row) => row.signedURL && !row.error)
      .map((row) => [row.path.replace(/\.jpg$/, ''), `${SUPABASE_URL}/storage/v1${row.signedURL}`]));
  } catch {
    return new Map();
  }
}
