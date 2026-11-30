-- RK BlogSphere multimedia Gallery + Super Admin-only access
-- Run in Supabase SQL Editor. Review existing policies before applying to production.

-- Expand private gallery bucket for images, video, audio and PDF.
INSERT INTO storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
VALUES ('gallery-images','gallery-images',false,104857600,
 ARRAY['image/jpeg','image/png','image/webp','image/gif',
 'video/mp4','video/webm','video/ogg','video/quicktime',
 'audio/mpeg','audio/wav','audio/ogg','audio/webm','audio/mp4','audio/aac',
 'application/pdf'])
ON CONFLICT (id) DO UPDATE SET public=false,file_size_limit=104857600,
 allowed_mime_types=EXCLUDED.allowed_mime_types;

-- Remove old image-only constraint and allow the requested media MIME types.
ALTER TABLE public.gallery_images DROP CONSTRAINT IF EXISTS gallery_images_image_mime_check;
ALTER TABLE public.gallery_images DROP CONSTRAINT IF EXISTS gallery_images_file_size_check;
ALTER TABLE public.gallery_images DROP CONSTRAINT IF EXISTS gallery_images_media_mime_check;
ALTER TABLE public.gallery_images DROP CONSTRAINT IF EXISTS gallery_images_media_size_check;
ALTER TABLE public.gallery_images ADD CONSTRAINT gallery_images_media_mime_check CHECK (
 mime_type IN ('image/jpeg','image/png','image/webp','image/gif',
 'video/mp4','video/webm','video/ogg','video/quicktime',
 'audio/mpeg','audio/wav','audio/ogg','audio/webm','audio/mp4','audio/aac',
 'application/pdf')
);
ALTER TABLE public.gallery_images ADD CONSTRAINT gallery_images_media_size_check CHECK (file_size > 0 AND file_size <= 104857600);
ALTER TABLE public.gallery_images ALTER COLUMN image_url DROP NOT NULL;

ALTER TABLE public.gallery_images ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.gallery_images FROM anon;
GRANT SELECT,INSERT,DELETE ON public.gallery_images TO authenticated;
DROP POLICY IF EXISTS "rkb_gallery_images_authenticated_read" ON public.gallery_images;
DROP POLICY IF EXISTS "rkb_gallery_images_public_read" ON public.gallery_images;
DROP POLICY IF EXISTS "rkb_gallery_images_editor_upload" ON public.gallery_images;
DROP POLICY IF EXISTS "rkb_gallery_images_editor_delete" ON public.gallery_images;
DROP POLICY IF EXISTS "rkb_gallery_super_admin_select" ON public.gallery_images;
DROP POLICY IF EXISTS "rkb_gallery_super_admin_insert" ON public.gallery_images;
DROP POLICY IF EXISTS "rkb_gallery_super_admin_delete" ON public.gallery_images;
CREATE POLICY "rkb_gallery_super_admin_select" ON public.gallery_images FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=auth.uid() AND p.role='super_admin'));
CREATE POLICY "rkb_gallery_super_admin_insert" ON public.gallery_images FOR INSERT TO authenticated
WITH CHECK (uploaded_by=auth.uid() AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=auth.uid() AND p.role='super_admin'));
CREATE POLICY "rkb_gallery_super_admin_delete" ON public.gallery_images FOR DELETE TO authenticated
USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=auth.uid() AND p.role='super_admin'));

-- Private Storage object access is restricted to Super Admin only.
DROP POLICY IF EXISTS "rkb_gallery_storage_authenticated_read" ON storage.objects;
DROP POLICY IF EXISTS "rkb_gallery_storage_public_read" ON storage.objects;
DROP POLICY IF EXISTS "rkb_gallery_storage_editor_upload" ON storage.objects;
DROP POLICY IF EXISTS "rkb_gallery_storage_editor_delete" ON storage.objects;
DROP POLICY IF EXISTS "rkb_gallery_super_admin_storage_select" ON storage.objects;
DROP POLICY IF EXISTS "rkb_gallery_super_admin_storage_insert" ON storage.objects;
DROP POLICY IF EXISTS "rkb_gallery_super_admin_storage_delete" ON storage.objects;
CREATE POLICY "rkb_gallery_super_admin_storage_select" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id='gallery-images' AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=auth.uid() AND p.role='super_admin'));
CREATE POLICY "rkb_gallery_super_admin_storage_insert" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id='gallery-images' AND (storage.foldername(name))[1]=auth.uid()::text AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=auth.uid() AND p.role='super_admin'));
CREATE POLICY "rkb_gallery_super_admin_storage_delete" ON storage.objects FOR DELETE TO authenticated
USING (bucket_id='gallery-images' AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=auth.uid() AND p.role='super_admin'));

-- Source backup bucket (private, 50 MB maximum per ZIP).
INSERT INTO storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
VALUES ('rk-source-backups','rk-source-backups',false,52428800,ARRAY['application/zip','application/x-zip-compressed'])
ON CONFLICT (id) DO UPDATE SET public=false,file_size_limit=52428800,allowed_mime_types=EXCLUDED.allowed_mime_types;
DROP POLICY IF EXISTS "rk_source_backup_super_admin_select" ON storage.objects;
DROP POLICY IF EXISTS "rk_source_backup_super_admin_insert" ON storage.objects;
DROP POLICY IF EXISTS "rk_source_backup_super_admin_delete" ON storage.objects;
CREATE POLICY "rk_source_backup_super_admin_select" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id='rk-source-backups' AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=auth.uid() AND p.role='super_admin'));
CREATE POLICY "rk_source_backup_super_admin_insert" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id='rk-source-backups' AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=auth.uid() AND p.role='super_admin'));
CREATE POLICY "rk_source_backup_super_admin_delete" ON storage.objects FOR DELETE TO authenticated
USING (bucket_id='rk-source-backups' AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=auth.uid() AND p.role='super_admin'));

-- NOTE: This SQL does not change article data. Gallery remains independent of posts.
