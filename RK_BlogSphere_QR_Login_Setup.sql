-- RK BlogSphere: secure, one-time QR device login
-- The website browser never receives the Supabase service-role key.

BEGIN;

CREATE TABLE IF NOT EXISTS public.qr_login_challenges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  challenge_hash TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'expired')),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  token_hash TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  approved_at TIMESTAMPTZ,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS qr_login_challenges_expires_idx
  ON public.qr_login_challenges (expires_at);

CREATE INDEX IF NOT EXISTS qr_login_challenges_status_idx
  ON public.qr_login_challenges (status, expires_at);

ALTER TABLE public.qr_login_challenges ENABLE ROW LEVEL SECURITY;

-- No direct browser access: only the Edge Function uses service_role.
REVOKE ALL ON TABLE public.qr_login_challenges FROM anon, authenticated;
GRANT ALL ON TABLE public.qr_login_challenges TO service_role;

COMMIT;

-- Verify table and RLS are enabled.
SELECT
  c.relname AS table_name,
  c.relrowsecurity AS rls_enabled
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname = 'qr_login_challenges';
