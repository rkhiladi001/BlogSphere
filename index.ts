import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const SITE_URL = (Deno.env.get("SITE_URL") || "https://rkblogsphere.netlify.app").replace(/\/$/, "");
const DEFAULT_ORIGINS = [
  "https://rkblogsphere.netlify.app",
  "https://rkblogspher.netlify.app"
];
const ALLOWED_ORIGINS = new Set([
  SITE_URL,
  ...DEFAULT_ORIGINS,
  ...(Deno.env.get("ALLOWED_ORIGINS") || "")
    .split(",")
    .map((value) => value.trim().replace(/\/$/, ""))
    .filter(Boolean),
]);

// Includes the headers used by Supabase JS browser clients, including newer
// retry/trace headers. Origin is still restricted to the configured sites.
function corsHeadersFor(origin: string | null) {
  const allowOrigin = origin && ALLOWED_ORIGINS.has(origin) ? origin : SITE_URL;
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-retry-count, traceparent, tracestate, baggage",
    "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
}

const admin = SUPABASE_URL && SERVICE_ROLE_KEY
  ? createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
  : null;

function json(data: Record<string, unknown>, status = 200, origin: string | null = null) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeadersFor(origin),
      "Content-Type": "application/json",
      "Cache-Control": "no-store, max-age=0",
    },
  });
}

function validToken(token: unknown): token is string {
  return typeof token === "string" && /^[a-f0-9]{64}$/.test(token);
}

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");

  if (req.method === "OPTIONS") {
    if (origin && !ALLOWED_ORIGINS.has(origin)) {
      return new Response("Origin not allowed", {
        status: 403,
        headers: corsHeadersFor(null),
      });
    }
    return new Response("ok", { headers: corsHeadersFor(origin) });
  }

  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405, origin);
  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    return json({ error: `Origin ${origin} is not allowed. Add it to ALLOWED_ORIGINS in Supabase Function Secrets.` }, 403, origin);
  }
  if (!admin) {
    return json({ error: "Missing Edge Function secrets. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in Supabase Function Secrets, then redeploy." }, 500, origin);
  }

  try {
    let body: { action?: string; challenge_token?: string };
    try { body = await req.json(); }
    catch { return json({ error: "Invalid JSON body" }, 400, origin); }

    // ACTION: Create a short-lived desktop pairing challenge.
    if (body.action === "start") {
      const rawToken = newToken();
      const challengeHash = await sha256(rawToken);
      const expiresAt = new Date(Date.now() + 120_000).toISOString();

      await admin.from("qr_login_challenges")
        .delete()
        .lt("expires_at", new Date(Date.now() - 86_400_000).toISOString());

      const { error } = await admin.from("qr_login_challenges").insert({
        challenge_hash: challengeHash,
        status: "pending",
        expires_at: expiresAt,
      });
      if (error) {
        console.error("QR challenge insert failed:", error.message);
        return json({ error: `Could not create QR challenge: ${error.message}` }, 500, origin);
      }

      // Use the same allowed origin the desktop is currently visiting, so the
      // phone opens the matching Netlify domain and keeps its auth session.
      const approvalOrigin = origin && ALLOWED_ORIGINS.has(origin) ? origin : SITE_URL;
      return json({
        challenge_token: rawToken,
        approve_url: `${approvalOrigin}/qr-approve.html?token=${rawToken}`,
        expires_at: expiresAt,
      }, 200, origin);
    }

    if (!validToken(body.challenge_token)) {
      return json({ error: "Invalid or missing QR challenge token" }, 400, origin);
    }
    const challengeHash = await sha256(body.challenge_token);

    // ACTION: Approve a desktop login from a signed-in phone.
    if (body.action === "approve") {
      const authorization = req.headers.get("Authorization") || "";
      if (!authorization.startsWith("Bearer ")) {
        return json({ error: "Sign in on this phone before approving the login." }, 401, origin);
      }
      const accessToken = authorization.slice("Bearer ".length).trim();
      const { data: userData, error: userError } = await admin.auth.getUser(accessToken);
      if (userError || !userData.user?.email) {
        return json({ error: "Phone sign-in session is invalid or expired. Sign in again." }, 401, origin);
      }

      const { data: challenge, error: lookupError } = await admin.from("qr_login_challenges")
        .select("id,status,expires_at")
        .eq("challenge_hash", challengeHash)
        .maybeSingle();
      if (lookupError || !challenge) return json({ error: "QR request not found. Generate a new QR code." }, 404, origin);
      if (challenge.status !== "pending") return json({ error: "This QR request has already been approved or used." }, 409, origin);
      if (new Date(challenge.expires_at).getTime() < Date.now()) {
        await admin.from("qr_login_challenges").update({ status: "expired" }).eq("id", challenge.id).eq("status", "pending");
        return json({ error: "QR code expired. Generate a new one." }, 410, origin);
      }

      const { data: linkData, error: linkError } = await admin.auth.admin.generateLink({
        type: "magiclink",
        email: userData.user.email,
        options: { redirectTo: `${approvalOriginFor(origin)}/index.html` },
      });
      const tokenHash = linkData?.properties?.hashed_token;
      if (linkError || !tokenHash) {
        console.error("QR magic-link creation failed:", linkError?.message);
        return json({ error: "Could not create the one-time desktop sign-in token. Check Auth URL configuration." }, 500, origin);
      }

      const { data: updated, error: updateError } = await admin.from("qr_login_challenges")
        .update({
          status: "approved",
          user_id: userData.user.id,
          token_hash: tokenHash,
          approved_at: new Date().toISOString(),
        })
        .eq("id", challenge.id)
        .eq("status", "pending")
        .gt("expires_at", new Date().toISOString())
        .select("id")
        .maybeSingle();
      if (updateError || !updated) return json({ error: "QR request expired or was already handled. Generate a new one." }, 409, origin);
      return json({ status: "approved" }, 200, origin);
    }

    // ACTION: Desktop polls and atomically consumes the one-time token hash.
    if (body.action === "poll") {
      const { data: challenge, error } = await admin.from("qr_login_challenges")
        .select("id,status,expires_at")
        .eq("challenge_hash", challengeHash)
        .maybeSingle();
      if (error || !challenge) return json({ status: "expired" }, 200, origin);

      if (challenge.status === "pending" && new Date(challenge.expires_at).getTime() < Date.now()) {
        await admin.from("qr_login_challenges").update({ status: "expired" }).eq("id", challenge.id).eq("status", "pending");
        return json({ status: "expired" }, 200, origin);
      }
      if (challenge.status !== "approved") return json({ status: challenge.status }, 200, origin);

      const { data: claimed, error: claimError } = await admin.from("qr_login_challenges")
        .update({ consumed_at: new Date().toISOString() })
        .eq("id", challenge.id)
        .eq("status", "approved")
        .is("consumed_at", null)
        .select("token_hash")
        .maybeSingle();
      if (claimError) return json({ error: "Could not claim the one-time login token." }, 500, origin);
      if (!claimed?.token_hash) return json({ status: "consumed" }, 200, origin);
      return json({ status: "approved", token_hash: claimed.token_hash }, 200, origin);
    }

    return json({ error: "Unknown action" }, 400, origin);
  } catch (error) {
    console.error("qr-auth unhandled error:", error);
    return json({ error: "Unexpected QR service error. Check Supabase Function Logs." }, 500, origin);
  }
});

function approvalOriginFor(origin: string | null): string {
  return origin && ALLOWED_ORIGINS.has(origin) ? origin : SITE_URL;
}
