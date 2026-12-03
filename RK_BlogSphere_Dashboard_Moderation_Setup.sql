-- RK BlogSphere dashboard + article moderation migration
-- Safe additive migration: adds review note metadata without deleting existing posts.

ALTER TABLE public.posts
  ADD COLUMN IF NOT EXISTS moderation_note text,
  ADD COLUMN IF NOT EXISTS moderated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS moderated_at timestamptz;

CREATE INDEX IF NOT EXISTS posts_status_created_at_idx
  ON public.posts (status, created_at DESC);

COMMENT ON COLUMN public.posts.moderation_note IS
  'Latest moderation feedback visible to the author and authorized editorial roles.';
COMMENT ON COLUMN public.posts.moderated_by IS
  'Auth user ID of the last editor/admin who moderated this post.';
COMMENT ON COLUMN public.posts.moderated_at IS
  'Timestamp of the last moderation action.';
