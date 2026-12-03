
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const SITE_URL = (
  Deno.env.get("SITE_URL") ||
  "https://rkblogsphere.netlify.app"
).replace(/\/$/, "");

const ALLOWED_ORIGINS = new Set([
  SITE_URL,
  "https://rkblogsphere.netlify.app",

  // Legacy Netlify alias
  "https://rkblogspher.netlify.app",

  ...(Deno.env.get("ALLOWED_ORIGINS") || "")
    .split(",")
    .map((value) => value.trim().replace(/\/$/, ""))
    .filter(Boolean),
]);

function corsHeadersFor(origin: string | null) {
  const allowedOrigin =
    origin && ALLOWED_ORIGINS.has(origin) ? origin : SITE_URL;

  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

const admin = createClient(
  SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY,
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  },
);

function json(
  data: Record<string, unknown>,
  status = 200,
  origin: string | null = null,
) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeadersFor(origin),
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

function validToken(token: unknown): token is string {
  return (
    typeof token === "string" &&
    /^[a-f0-9]{64}$/.test(token)
  );
}

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );

  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));

  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");

  // CORS preflight
  if (req.method === "OPTIONS") {
    if (origin && !ALLOWED_ORIGINS.has(origin)) {
      return new Response("Origin not allowed", {
        status: 403,
        headers: corsHeadersFor(SITE_URL),
      });
    }

    return new Response("ok", {
      headers: corsHeadersFor(origin),
    });
  }

  if (req.method !== "POST") {
    return json(
      { error: "Method not allowed" },
      405,
      origin,
    );
  }

  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    return json(
      {
        error:
          "Origin not allowed. Add this website origin to ALLOWED_ORIGINS in Edge Function secrets.",
      },
      403,
      origin,
    );
  }

  let body: {
    action?: string;
    challenge_token?: string;
  };

  try {
    body = await req.json();
  } catch {
    return json(
      { error: "Invalid JSON body" },
      400,
      origin,
    );
  }

  // =========================================
  // ACTION 1: START QR LOGIN
  // =========================================

  if (body.action === "start") {
    const rawToken = newToken();
    const challengeHash = await sha256(rawToken);

    const expiresAt = new Date(
      Date.now() + 120_000,
    ).toISOString();

    // Remove old expired records
    await admin
      .from("qr_login_challenges")
      .delete()
      .lt(
        "expires_at",
        new Date(Date.now() - 86_400_000).toISOString(),
      );

    const { error } = await admin
      .from("qr_login_challenges")
      .insert({
        challenge_hash: challengeHash,
        status: "pending",
        expires_at: expiresAt,
      });

    if (error) {
      return json(
        {
          error:
            "Could not create QR login challenge. Apply the QR login SQL migration first.",
        },
        500,
        origin,
      );
    }

    return json(
      {
        challenge_token: rawToken,
        approve_url:
          `${SITE_URL}/qr-approve.html?token=${rawToken}`,
        expires_at: expiresAt,
      },
      200,
      origin,
    );
  }

  // Validate challenge token
  if (!validToken(body.challenge_token)) {
    return json(
      { error: "Invalid or missing QR challenge token" },
      400,
      origin,
    );
  }

  const challengeHash = await sha256(
    body.challenge_token,
  );

  // =========================================
  // ACTION 2: APPROVE QR LOGIN
  // =========================================

  if (body.action === "approve") {
    const authorization =
      req.headers.get("Authorization") || "";

    if (!authorization.startsWith("Bearer ")) {
      return json(
        {
          error:
            "Sign in on this phone before approving the login",
        },
        401,
        origin,
      );
    }

    const accessToken = authorization
      .slice("Bearer ".length)
      .trim();

    const { data: userData, error: userError } =
      await admin.auth.getUser(accessToken);

    if (userError || !userData.user?.email) {
      return json(
        {
          error:
            "Your phone sign-in session is not valid. Please sign in again.",
        },
        401,
        origin,
      );
    }

    const { data: challenge, error: lookupError } =
      await admin
        .from("qr_login_challenges")
        .select("id,status,expires_at")
        .eq("challenge_hash", challengeHash)
        .maybeSingle();

    if (lookupError || !challenge) {
      return json(
        {
          error:
            "QR request not found. Generate a new code.",
        },
        404,
        origin,
      );
    }

    if (challenge.status !== "pending") {
      return json(
        {
          error:
            "This QR request has already been used or approved.",
        },
        409,
        origin,
      );
    }

    if (
      new Date(challenge.expires_at).getTime() <
      Date.now()
    ) {
      await admin
        .from("qr_login_challenges")
        .update({ status: "expired" })
        .eq("id", challenge.id)
        .eq("status", "pending");

      return json(
        {
          error:
            "This QR code has expired. Generate a new one.",
        },
        410,
        origin,
      );
    }

    // Generate one-time desktop sign-in token
    const { data: linkData, error: linkError } =
      await admin.auth.admin.generateLink({
        type: "magiclink",
        email: userData.user.email,
        options: {
          redirectTo: `${SITE_URL}/index.html`,
        },
      });

    const tokenHash =
      linkData?.properties?.hashed_token;

    if (linkError || !tokenHash) {
      return json(
        {
          error:
            "Could not create a one-time desktop sign-in token.",
        },
        500,
        origin,
      );
    }

    const { data: updated, error: updateError } =
      await admin
        .from("qr_login_challenges")
        .update({
          status: "approved",
          user_id: userData.user.id,
          token_hash: tokenHash,
          approved_at: new Date().toISOString(),
        })
        .eq("id", challenge.id)
        .eq("status", "pending")
        .gt(
          "expires_at",
          new Date().toISOString(),
        )
        .select("id")
        .maybeSingle();

    if (updateError || !updated) {
      return json(
        {
          error:
            "The QR request expired or was already handled. Generate a new code.",
        },
        409,
        origin,
      );
    }

    return json(
      { status: "approved" },
      200,
      origin,
    );
  }

  // =========================================
  // ACTION 3: POLL QR LOGIN STATUS
  // =========================================

  if (body.action === "poll") {
    const { data: challenge, error } =
      await admin
        .from("qr_login_challenges")
        .select("id,status,expires_at")
        .eq("challenge_hash", challengeHash)
        .maybeSingle();

    if (error || !challenge) {
      return json(
        { status: "expired" },
        200,
        origin,
      );
    }

    if (
      challenge.status === "pending" &&
      new Date(challenge.expires_at).getTime() <
        Date.now()
    ) {
      await admin
        .from("qr_login_challenges")
        .update({ status: "expired" })
        .eq("id", challenge.id)
        .eq("status", "pending");

      return json(
        { status: "expired" },
        200,
        origin,
      );
    }

    if (challenge.status !== "approved") {
      return json(
        { status: challenge.status },
        200,
        origin,
      );
    }

    // Atomic one-time claim
    const { data: claimed, error: claimError } =
      await admin
        .from("qr_login_challenges")
        .update({
          consumed_at: new Date().toISOString(),
        })
        .eq("id", challenge.id)
        .eq("status", "approved")
        .is("consumed_at", null)
        .select("token_hash")
        .maybeSingle();

    if (claimError) {
      return json(
        {
          error:
            "Could not claim the one-time login token.",
        },
        500,
        origin,
      );
    }

    if (!claimed?.token_hash) {
      return json(
        { status: "consumed" },
        200,
        origin,
      );
    }

    return json(
      {
        status: "approved",
        token_hash: claimed.token_hash,
      },
      200,
      origin,
    );
  }

  return json(
    { error: "Unknown action" },
    400,
    origin,
  );
});
          
