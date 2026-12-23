-- RK BlogSphere: Cloud Vault (Up to 3 GB links from Google Drive, TeraBox, etc.)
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


-- Storage bucket for direct Cloud Vault file uploads & downloads
INSERT INTO storage.buckets (id, name, public)
VALUES ('cloud-vault', 'cloud-vault', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "cloud_vault_storage_read" ON storage.objects;
CREATE POLICY "cloud_vault_storage_read"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (bucket_id = 'cloud-vault');

DROP POLICY IF EXISTS "cloud_vault_storage_super_admin_write" ON storage.objects;
CREATE POLICY "cloud_vault_storage_super_admin_write"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'cloud-vault' AND public.rk_is_super_admin());

DROP POLICY IF EXISTS "cloud_vault_storage_super_admin_delete" ON storage.objects;
CREATE POLICY "cloud_vault_storage_super_admin_delete"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (bucket_id = 'cloud-vault' AND public.rk_is_super_admin());
