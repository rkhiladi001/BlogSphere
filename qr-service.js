/* RK BlogSphere QR pairing transport.
   Uses the project's public/publishable key in apikey and an authenticated
   phone user's access token only for the approval action. Never stores keys. */
(() => {
  'use strict';
  const cfg = window.BLOGSPHERE_CONFIG || {};

  function endpoint() {
    const base = String(cfg.SUPABASE_URL || '').trim().replace(/\/+$/, '');
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(base)) {
      throw new Error('Supabase Project URL in config.js is missing or invalid.');
    }
    if (!String(cfg.SUPABASE_ANON_KEY || '').trim()) {
      throw new Error('Supabase publishable/anon key is missing in config.js.');
    }
    return `${base}/functions/v1/qr-auth`;
  }

  async function request(payload, accessToken) {
    const url = endpoint();
    const headers = {
      apikey: String(cfg.SUPABASE_ANON_KEY).trim(),
      'Content-Type': 'application/json',
      Accept: 'application/json'
    };
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

    let response;
    try {
      response = await fetch(url, {
        method: 'POST',
        mode: 'cors',
        cache: 'no-store',
        headers,
        body: JSON.stringify(payload)
      });
    } catch (error) {
      const message = String(error?.message || 'Network request failed');
      throw new Error(
        `QR service could not be reached at ${url}. Website origin: ${location.origin}. ` +
        `Deploy the qr-auth Edge Function and allow this exact origin in ALLOWED_ORIGINS. ` +
        `A browser network/CORS error occurred (${message}). Check Supabase → Edge Functions → qr-auth → Invocations and Logs.`
      );
    }

    const raw = await response.text();
    let data = {};
    if (raw) {
      try { data = JSON.parse(raw); }
      catch { data = { error: raw.slice(0, 400) }; }
    }

    if (!response.ok) {
      let detail = data.error || data.message || `HTTP ${response.status}`;
      if (response.status === 404) detail += ' — Function name/path not found. Deploy function named qr-auth.';
      if (response.status === 401 || response.status === 403) detail += ' — Check Edge Function JWT verification and CORS allow-list.';
      if (response.status >= 500) detail += ' — Open Supabase Function Logs for the server-side cause.';
      throw new Error(`QR service error: ${detail}`);
    }
    return data;
  }

  window.RKQR = Object.freeze({ request });
})();
