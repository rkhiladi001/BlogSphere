-- RK BlogSphere Advanced Article Studio (additive migration)
-- Existing Supabase project only. Does not drop or rewrite existing posts.

BEGIN;

-- Allow the additional 'scheduled' state while preserving existing stored status values.
-- Other article rows are not rewritten. Existing custom statuses already in use are retained.
DO $$
DECLARE
  c record;
  allowed_statuses text[];
BEGIN
  SELECT COALESCE(array_agg(DISTINCT status::text), ARRAY[]::text[])
    INTO allowed_statuses
  FROM public.posts
  WHERE status IS NOT NULL;

  allowed_statuses := ARRAY(
    SELECT DISTINCT s
    FROM unnest(allowed_statuses || ARRAY['draft','pending','published','archived','rejected','scheduled']::text[]) AS s
  );

  FOR c IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'public.posts'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%status%'
  LOOP
    EXECUTE format('ALTER TABLE public.posts DROP CONSTRAINT %I', c.conname);
  END LOOP;

  EXECUTE format(
    'ALTER TABLE public.posts ADD CONSTRAINT rkb_posts_status_valid CHECK (status::text = ANY (%L::text[]))',
    allowed_statuses
  );
END $$;

-- Private revision history: author sees own revisions; Editors/Admins/Super Admins can review them.
CREATE TABLE IF NOT EXISTS public.post_revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  author_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  label text NOT NULL DEFAULT 'Saved version',
  snapshot jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS post_revisions_post_created_idx
  ON public.post_revisions (post_id, created_at DESC);
CREATE INDEX IF NOT EXISTS posts_scheduled_due_idx ON public.posts (scheduled_at) WHERE status = 'scheduled';
ALTER TABLE public.post_revisions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.post_revisions FROM anon;
GRANT SELECT, INSERT, DELETE ON public.post_revisions TO authenticated;

DROP POLICY IF EXISTS rk_post_revisions_read ON public.post_revisions;
CREATE POLICY rk_post_revisions_read ON public.post_revisions
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.posts p
      WHERE p.id = post_revisions.post_id
        AND (
          p.author_id = auth.uid()
          OR EXISTS (
            SELECT 1 FROM public.profiles pr
            WHERE pr.id = auth.uid()
              AND lower(replace(pr.role::text, ' ', '_')) IN ('editor','admin','super_admin')
          )
        )
    )
  );

DROP POLICY IF EXISTS rk_post_revisions_insert ON public.post_revisions;
CREATE POLICY rk_post_revisions_insert ON public.post_revisions
  FOR INSERT TO authenticated
  WITH CHECK (
    author_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.posts p
      WHERE p.id = post_revisions.post_id
        AND (
          p.author_id = auth.uid()
          OR EXISTS (
            SELECT 1 FROM public.profiles pr
            WHERE pr.id = auth.uid()
              AND lower(replace(pr.role::text, ' ', '_')) IN ('editor','admin','super_admin')
          )
        )
    )
  );

DROP POLICY IF EXISTS rk_post_revisions_delete ON public.post_revisions;
CREATE POLICY rk_post_revisions_delete ON public.post_revisions
  FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.posts p
      WHERE p.id = post_revisions.post_id
        AND (
          p.author_id = auth.uid()
          OR EXISTS (
            SELECT 1 FROM public.profiles pr
            WHERE pr.id = auth.uid()
              AND lower(replace(pr.role::text, ' ', '_')) IN ('editor','admin','super_admin')
          )
        )
    )
  );

-- Public article media bucket: only authenticated writing roles may upload into their own UID folder.
-- Files placed here are intended for published articles and are publicly readable by URL.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'rk-article-studio-media', 'rk-article-studio-media', true, 52428800,
  ARRAY[
    'image/jpeg','image/png','image/webp','image/gif','image/avif',
    'video/mp4','video/webm','video/quicktime',
    'audio/mpeg','audio/mp4','audio/x-m4a','audio/wav','audio/x-wav','audio/ogg','audio/webm','audio/aac',
    'application/pdf'
  ]::text[]
)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  public = true,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS rk_article_media_insert_own ON storage.objects;
CREATE POLICY rk_article_media_insert_own ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'rk-article-studio-media'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND EXISTS (
      SELECT 1 FROM public.profiles pr
      WHERE pr.id = auth.uid()
        AND coalesce(pr.is_active, true) = true
        AND lower(replace(pr.role::text, ' ', '_')) IN ('contributor','author','editor','admin','super_admin')
    )
  );

DROP POLICY IF EXISTS rk_article_media_delete_own ON storage.objects;
CREATE POLICY rk_article_media_delete_own ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'rk-article-studio-media'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );


-- Flexible tag writer: supports the site's existing posts.tags column whether it is text, text[], JSON or JSONB.
-- If a legacy installation has no tags column, it stores tags in the fallback metadata table.
CREATE TABLE IF NOT EXISTS public.post_studio_metadata (
  post_id uuid PRIMARY KEY REFERENCES public.posts(id) ON DELETE CASCADE,
  tags jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.post_studio_metadata ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.post_studio_metadata FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.post_studio_metadata TO authenticated;
DROP POLICY IF EXISTS rk_post_studio_metadata_owner_all ON public.post_studio_metadata;
CREATE POLICY rk_post_studio_metadata_owner_all ON public.post_studio_metadata
  FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.posts p WHERE p.id = post_id AND
      (p.author_id = auth.uid() OR EXISTS (SELECT 1 FROM public.profiles pr WHERE pr.id = auth.uid() AND lower(replace(pr.role::text,' ','_')) IN ('editor','admin','super_admin'))))
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.posts p WHERE p.id = post_id AND
      (p.author_id = auth.uid() OR EXISTS (SELECT 1 FROM public.profiles pr WHERE pr.id = auth.uid() AND lower(replace(pr.role::text,' ','_')) IN ('editor','admin','super_admin'))))
  );

CREATE OR REPLACE FUNCTION public.rk_save_post_tags(p_post_id uuid, p_tags text[])
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE tag_type text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.posts p
    WHERE p.id = p_post_id
      AND (p.author_id = auth.uid() OR EXISTS (
        SELECT 1 FROM public.profiles pr WHERE pr.id = auth.uid()
          AND lower(replace(pr.role::text,' ','_')) IN ('editor','admin','super_admin')
      ))
  ) THEN
    RAISE EXCEPTION 'You do not have permission to update article tags.';
  END IF;

  SELECT data_type INTO tag_type
  FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'posts' AND column_name = 'tags';

  IF tag_type = 'ARRAY' THEN
    EXECUTE 'UPDATE public.posts SET tags = $1 WHERE id = $2' USING COALESCE(p_tags, ARRAY[]::text[]), p_post_id;
  ELSIF tag_type = 'jsonb' THEN
    EXECUTE 'UPDATE public.posts SET tags = $1 WHERE id = $2' USING to_jsonb(COALESCE(p_tags, ARRAY[]::text[])), p_post_id;
  ELSIF tag_type = 'json' THEN
    EXECUTE 'UPDATE public.posts SET tags = $1 WHERE id = $2' USING to_json(COALESCE(p_tags, ARRAY[]::text[])), p_post_id;
  ELSIF tag_type IS NOT NULL THEN
    EXECUTE 'UPDATE public.posts SET tags = $1 WHERE id = $2' USING array_to_string(COALESCE(p_tags, ARRAY[]::text[]), ', '), p_post_id;
  ELSE
    INSERT INTO public.post_studio_metadata(post_id, tags, updated_at)
    VALUES (p_post_id, to_jsonb(COALESCE(p_tags, ARRAY[]::text[])), now())
    ON CONFLICT (post_id) DO UPDATE SET tags = EXCLUDED.tags, updated_at = now();
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.rk_save_post_tags(uuid, text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rk_save_post_tags(uuid, text[]) TO authenticated;

-- Public, sanitized reader settings. No private site settings are returned by this function.
CREATE OR REPLACE FUNCTION public.get_article_motion_settings()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT value FROM public.site_settings WHERE key = 'article_motion_settings' LIMIT 1),
    '{"enabled":true,"defaultEffect":"none","intensity":"medium","mobileEnabled":true,"imageAnimations":true,"scrollAnimations":true,"respectReducedMotion":true}'::jsonb
  );
$$;
REVOKE ALL ON FUNCTION public.get_article_motion_settings() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_article_motion_settings() TO anon, authenticated;

-- Scheduled publishing worker. It only publishes rows the editor/admin has already moved to status='scheduled'.
CREATE OR REPLACE FUNCTION public.rk_publish_due_articles()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE published_count integer := 0;
BEGIN
  UPDATE public.posts
  SET status = 'published',
      published_at = COALESCE(published_at, now()),
      updated_at = now()
  WHERE status = 'scheduled'
    AND scheduled_at IS NOT NULL
    AND scheduled_at <= now();
  GET DIAGNOSTICS published_count = ROW_COUNT;
  RETURN published_count;
END;
$$;
REVOKE ALL ON FUNCTION public.rk_publish_due_articles() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rk_publish_due_articles() TO service_role;

COMMIT;

-- Verification
SELECT to_regclass('public.post_revisions') AS revision_table;
SELECT id, name, public, file_size_limit
FROM storage.buckets WHERE id = 'rk-article-studio-media';

-- OPTIONAL SCHEDULER:
-- Enable pg_cron in Supabase Dashboard > Database > Extensions, then run once:
-- SELECT cron.schedule('rk-publish-due-articles','* * * * *','SELECT public.rk_publish_due_articles();');
-- The function only publishes posts that an Editor/Admin already approved into status='scheduled'.
