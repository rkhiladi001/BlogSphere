-- RK BlogSphere: Cloud Vault (up to 3 GB cloud links for Google Drive, TeraBox, OneDrive, Dropbox, etc.)
-- Run in Supabase SQL Editor

CREATE TABLE IF NOT EXISTS public.cloud_vault_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  provider text NOT NULL DEFAULT 'other',
  source_url text NOT NULL,
  embed_url text,
  media_type text NOT NULL DEFAULT 'video',
  size_bytes bigint NOT NULL DEFAULT 0 CHECK (size_bytes >= 0 AND size_bytes <= 3221225472),
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.cloud_vault_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "cloud_vault_auth_read" ON public.cloud_vault_items;
CREATE POLICY "cloud_vault_auth_read"
  ON public.cloud_vault_items
  FOR SELECT
  TO authenticated
  USING (is_active = true OR public.rk_is_super_admin());

DROP POLICY IF EXISTS "cloud_vault_super_admin_write" ON public.cloud_vault_items;
CREATE POLICY "cloud_vault_super_admin_write"
  ON public.cloud_vault_items
  FOR ALL
  TO authenticated
  USING (public.rk_is_super_admin())
  WITH CHECK (public.rk_is_super_admin());
