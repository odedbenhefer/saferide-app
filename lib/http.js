// Shared HTTP helpers for the two functions: CORS, JSON answers, error codes (ARCHITECTURE 7).
export function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

export function fail(res, status, code, message) {
  send(res, status, { ok: false, code, message });
}

// Only POST (and its OPTIONS preflight) from the site's own origin. CORS is not security:
// from M3 on every request is also checked against the user's token.
export function withCors(handler) {
  return async function (req, res) {
    const allowed = process.env.ALLOWED_ORIGIN;
    res.setHeader('Vary', 'Origin');
    if (req.method !== 'POST' && req.method !== 'OPTIONS') {
      res.setHeader('Allow', 'POST, OPTIONS');
      return fail(res, 405, 'method_not_allowed', 'הפעולה אינה נתמכת.');
    }
    if (!allowed || req.headers.origin !== allowed) {
      return fail(res, 403, 'forbidden_origin', 'המקור אינו מורשה.');
    }
    res.setHeader('Access-Control-Allow-Origin', allowed);
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      return res.end();
    }
    try {
      await handler(req, res);
    } catch (error) {
      console.error(error.message);
      fail(res, 500, 'server_error', 'משהו השתבש. נסו שוב.');
    }
  };
}
