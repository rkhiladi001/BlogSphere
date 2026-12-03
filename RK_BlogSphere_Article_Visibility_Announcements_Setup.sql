-- ================================================================
-- RK BLOGSPHERE: OLD ARTICLE VISIBILITY + SITE ANNOUNCEMENT SETTINGS
-- This migration does not delete posts or automatically publish drafts.
-- ================================================================

BEGIN;

-- Normalize only rows which already represent publicly approved/live content.
UPDATE public.posts
SET status = 'published'
WHERE status IS NOT NULL
  AND lower(btrim(status)) IN ('published', 'approved', 'live')
  AND status <> 'published';

-- Remove legacy exact-case SELECT policies. Public readers can see only
-- published/approved/live content; authors can see their own rows; editors
-- and above can read all rows for moderation.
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

CREATE POLICY posts_select_visibility_normalized
ON public.posts
FOR SELECT
TO anon, authenticated
USING (
  lower(btrim(coalesce(status, ''))) IN ('published', 'approved', 'live')
  OR author_id = auth.uid()
  OR coalesce(public.is_editor(), false)
);

GRANT SELECT ON TABLE public.posts TO anon, authenticated;

-- Public website settings (site_updates, running_message and popup_ad) use
-- the existing site_settings table and its existing public SELECT policy.
-- Saving these values is still protected by the existing admin/super-admin
-- site_settings management policy. No new public write policy is added.

COMMIT;

-- Diagnostics: review which statuses remain. Draft/rejected/pending rows stay private.
SELECT
  coalesce(status, '<NULL>') AS status,
  count(*) AS article_count
FROM public.posts
GROUP BY status
ORDER BY status;
