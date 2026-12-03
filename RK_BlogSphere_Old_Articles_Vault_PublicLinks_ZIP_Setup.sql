-- ================================================================
-- RK BLOGSPHERE: OLD ARTICLE VISIBILITY + SUPER ADMIN VAULT + ZIP
-- Run once in Supabase SQL Editor as project owner.
-- Does not delete articles, vault records, or existing Storage files.
-- Requires public.current_user_role() and profiles.role.
-- ================================================================

BEGIN;

-- 1) Normalize only status values that already mean "published".
--    This changes casing/outer whitespace only; drafts/pending records
--    are not promoted or otherwise changed.
UPDATE public.posts
SET status = 'published'
WHERE status IS NOT NULL
  AND lower(btrim(status)) = 'published'
  AND status <> 'published';

-- 2) Replace the known exact-case public post policies with a normalized
--    public-read rule. Authors still see their own records; moderators
--    retain access to review/manage content.
DROP POLICY IF EXISTS posts_read ON public.posts;
DROP POLICY IF EXISTS rkb_posts_read_own_and_moderators ON public.posts;
DROP POLICY IF EXISTS posts_public_read_normalized ON public.posts;

CREATE POLICY posts_public_read_normalized
ON public.posts
FOR SELECT
TO anon, authenticated
USING (
  lower(btrim(coalesce(status, ''))) = 'published'
  OR author_id = auth.uid()
  OR coalesce(
    public.current_user_role() IN ('editor', 'admin', 'super_admin'),
    false
  )
);

-- 3) Ensure the private Super Admin vault table exists.
CREATE TABLE IF NOT EXISTS public.super_admin_vault (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  url text,
  login_id text,
  password_value text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.super_admin_vault
  ADD COLUMN IF NOT EXISTS title text,
  ADD COLUMN IF NOT EXISTS url text,
  ADD COLUMN IF NOT EXISTS login_id text,
  ADD COLUMN IF NOT EXISTS password_value text,
  ADD COLUMN IF NOT EXISTS notes text,
  ADD COLUMN IF NOT EXISTS created_at timestamptz DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();

ALTER TABLE public.super_admin_vault ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.super_admin_vault FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.super_admin_vault TO authenticated;

DROP POLICY IF EXISTS "vault superadmin only" ON public.super_admin_vault;
DROP POLICY IF EXISTS super_admin_vault_select ON public.super_admin_vault;
DROP POLICY IF EXISTS super_admin_vault_insert ON public.super_admin_vault;
DROP POLICY IF EXISTS super_admin_vault_update ON public.super_admin_vault;
DROP POLICY IF EXISTS super_admin_vault_delete ON public.super_admin_vault;

CREATE POLICY super_admin_vault_select
ON public.super_admin_vault FOR SELECT TO authenticated
USING (public.current_user_role() = 'super_admin');

CREATE POLICY super_admin_vault_insert
ON public.super_admin_vault FOR INSERT TO authenticated
WITH CHECK (public.current_user_role() = 'super_admin');

CREATE POLICY super_admin_vault_update
ON public.super_admin_vault FOR UPDATE TO authenticated
USING (public.current_user_role() = 'super_admin')
WITH CHECK (public.current_user_role() = 'super_admin');

CREATE POLICY super_admin_vault_delete
ON public.super_admin_vault FOR DELETE TO authenticated
USING (public.current_user_role() = 'super_admin');

-- 4) Create a PRIVATE Storage bucket for website ZIP backups.
--    Browser code uses a 100 MB maximum. Never make this bucket public.
INSERT INTO storage.buckets (
  id, name, public, file_size_limit, allowed_mime_types
)
VALUES (
  'rk-super-admin-website-archives',
  'rk-super-admin-website-archives',
  false,
  104857600,
  ARRAY['application/zip', 'application/x-zip-compressed', 'application/octet-stream']::text[]
)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  public = false,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS rk_super_admin_zip_select ON storage.objects;
DROP POLICY IF EXISTS rk_super_admin_zip_insert ON storage.objects;
DROP POLICY IF EXISTS rk_super_admin_zip_delete ON storage.objects;

CREATE POLICY rk_super_admin_zip_select
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'rk-super-admin-website-archives'
  AND public.current_user_role() = 'super_admin'
);

CREATE POLICY rk_super_admin_zip_insert
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'rk-super-admin-website-archives'
  AND public.current_user_role() = 'super_admin'
);

CREATE POLICY rk_super_admin_zip_delete
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'rk-super-admin-website-archives'
  AND public.current_user_role() = 'super_admin'
);

COMMIT;

-- ================================================================
-- VERIFICATION (read-only)
-- ================================================================
SELECT status, count(*) AS article_count
FROM public.posts
GROUP BY status
ORDER BY status;

SELECT id, name, public, file_size_limit
FROM storage.buckets
WHERE id = 'rk-super-admin-website-archives';

SELECT count(*) AS private_vault_records
FROM public.super_admin_vault;
