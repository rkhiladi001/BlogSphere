-- RK BlogSphere source ZIP backup storage setup.
-- The combined multimedia migration also contains these policies.
INSERT INTO storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
VALUES ('rk-source-backups','rk-source-backups',false,52428800,ARRAY['application/zip','application/x-zip-compressed'])
ON CONFLICT (id) DO UPDATE SET public=false,file_size_limit=52428800,allowed_mime_types=EXCLUDED.allowed_mime_types;
DROP POLICY IF EXISTS "rk_source_backup_super_admin_select" ON storage.objects;
DROP POLICY IF EXISTS "rk_source_backup_super_admin_insert" ON storage.objects;
DROP POLICY IF EXISTS "rk_source_backup_super_admin_delete" ON storage.objects;
CREATE POLICY "rk_source_backup_super_admin_select" ON storage.objects FOR SELECT TO authenticated USING (bucket_id='rk-source-backups' AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=auth.uid() AND p.role='super_admin'));
CREATE POLICY "rk_source_backup_super_admin_insert" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id='rk-source-backups' AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=auth.uid() AND p.role='super_admin'));
CREATE POLICY "rk_source_backup_super_admin_delete" ON storage.objects FOR DELETE TO authenticated USING (bucket_id='rk-source-backups' AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=auth.uid() AND p.role='super_admin'));
