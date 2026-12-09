-- OPTIONAL: Run only when Home feed reports an RLS / public SELECT policy error.
-- This policy itself allows public reading only for published rows. Review existing SELECT policies first.
-- It assumes the public.posts table has a status column and RLS is already enabled.

DO $$
BEGIN
  IF to_regclass('public.posts') IS NULL THEN
    RAISE EXCEPTION 'public.posts table was not found. Confirm the website posts table name first.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_class c
    WHERE c.oid = 'public.posts'::regclass AND c.relrowsecurity = true
  ) THEN
    RAISE EXCEPTION 'RLS is not enabled on public.posts. Review the existing policy setup before changing it; this optional script will not enable RLS automatically.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'posts' AND column_name = 'status'
  ) THEN
    RAISE EXCEPTION 'public.posts.status column was not found. Verify the actual post status column before proceeding.';
  END IF;
END $$;

DROP POLICY IF EXISTS "rkb_public_published_posts_read" ON public.posts;

CREATE POLICY "rkb_public_published_posts_read"
ON public.posts
FOR SELECT
TO anon, authenticated
USING (lower(btrim(status::text)) = 'published');

-- This is a permissive SELECT policy for published posts only. Existing
-- restrictive policies continue to apply. Draft and pending records remain private.
