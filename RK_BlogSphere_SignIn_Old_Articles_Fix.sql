-- RK BlogSphere: shared login support + safe visibility for existing public articles
-- Run once in Supabase SQL Editor. Back up the database first.
-- This does NOT publish drafts, pending, rejected, or unknown-status articles.

BEGIN;

DO $$
BEGIN
  IF to_regclass('public.posts') IS NULL THEN
    RAISE EXCEPTION 'public.posts table was not found. Stop and verify the posts table name.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'posts' AND column_name = 'status'
  ) THEN
    RAISE EXCEPTION 'public.posts.status column was not found. No changes were made.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'posts' AND column_name = 'author_id'
  ) THEN
    RAISE EXCEPTION 'public.posts.author_id column was not found. No changes were made.';
  END IF;

  IF to_regprocedure('public.is_editor()') IS NULL THEN
    RAISE EXCEPTION 'public.is_editor() function was not found. No changes were made.';
  END IF;
END $$;

-- Normalize only statuses that already mean public/approved content.
UPDATE public.posts
SET status = 'published'
WHERE status IS NOT NULL
  AND lower(btrim(status)) IN ('published', 'approved', 'live')
  AND status <> 'published';

-- Rebuild the SELECT policy set for posts with the site's intended visibility:
-- 1. Everyone may read published/approved/live articles.
-- 2. A signed-in author may read their own posts.
-- 3. Editors/Admins/Super Admins may read all posts for moderation.
-- No write policy is added or changed here.
DO $$
DECLARE p RECORD;
BEGIN
  FOR p IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'posts'
      AND cmd = 'SELECT'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.posts', p.policyname);
  END LOOP;
END $$;

ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;

CREATE POLICY rkb_posts_select_visibility
ON public.posts
FOR SELECT
TO anon, authenticated
USING (
  lower(btrim(coalesce(status, ''))) IN ('published', 'approved', 'live')
  OR author_id = auth.uid()
  OR coalesce(public.is_editor(), false)
);

GRANT SELECT ON TABLE public.posts TO anon, authenticated;

COMMIT;

-- Result 1: status summary. Draft/pending/rejected remain private.
SELECT
  coalesce(status, '<NULL>') AS status,
  count(*) AS article_count
FROM public.posts
GROUP BY status
ORDER BY status;

-- Result 2: most recent public articles now eligible for the Home page.
SELECT id, title, status, created_at
FROM public.posts
WHERE lower(btrim(coalesce(status, ''))) IN ('published', 'approved', 'live')
ORDER BY created_at DESC NULLS LAST
LIMIT 25;

-- Result 3: verify the active SELECT policies.
SELECT policyname, permissive, roles, cmd, qual
FROM pg_policies
WHERE schemaname = 'public' AND tablename = 'posts'
ORDER BY policyname;
