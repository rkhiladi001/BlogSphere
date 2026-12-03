-- ================================================================
-- RK BLOGSPHERE: RESTORE VISIBILITY OF ALREADY-PUBLISHED ARTICLES
-- Safe migration: does NOT promote drafts, pending or rejected rows.
-- ================================================================

BEGIN;

-- Normalize only status strings that already mean "published".
UPDATE public.posts
SET status = 'published'
WHERE status IS NOT NULL
  AND lower(btrim(status)) = 'published'
  AND status <> 'published';

-- Rebuild SELECT visibility policy to remove any older exact-case
-- SELECT policies that could hide previously published rows.
DO $$
DECLARE
  policy_row RECORD;
BEGIN
  FOR policy_row IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'posts'
      AND cmd = 'SELECT'
  LOOP
    EXECUTE format(
      'DROP POLICY IF EXISTS %I ON public.posts',
      policy_row.policyname
    );
  END LOOP;
END
$$;

ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;

CREATE POLICY posts_select_visibility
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

GRANT SELECT ON TABLE public.posts TO anon, authenticated;

COMMIT;

-- Read-only diagnostic: check what statuses remain after normalization.
SELECT
  coalesce(status, '<NULL>') AS status,
  count(*) AS article_count
FROM public.posts
GROUP BY status
ORDER BY status;

-- Only published rows are public. If older articles appear here as
-- draft/pending/approved/rejected, do not bulk-publish them blindly.
