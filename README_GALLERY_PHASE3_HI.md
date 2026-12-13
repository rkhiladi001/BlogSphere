# RK BlogSphere Gallery — Phase 3

Phase 3 adds Gallery privacy, sharing controls and engagement while retaining the Phase 1 library and Phase 2 media viewers.

## Features

- Per-item access levels: `Private`, `Shared link`, and `Public` (visible to signed-in Gallery users).
- Secure share tokens with optional expiry date/time and revoke control.
- Per-item download permission toggle and comments enable/disable toggle.
- Likes for signed-in users.
- Comments submitted as `pending`; Editors, Admins and Super Admins can approve or hide them from the built-in viewer.
- Delete own comments; Editors/Admins/Super Admins can delete comments.
- View count for library and shared-link views.
- Contributor and Author can upload and manage their own items; Editors/Admins/Super Admins can manage all Gallery items.
- RLS filters private items, and Storage remains private. Shared-link visitor access is limited to a valid active token.
- Existing Phase 2 share links are migrated to `visibility='shared'` and remain valid unless revoked/expired.

## Files changed

- `gallery.html`, `gallery.js`, `gallery.css`
- `gallery-view.html`, `gallery-view.js`
- `RK_BlogSphere_Gallery_Phase3_Setup.sql`

Other website pages, login, dashboard, header/footer, ads, logo and existing non-Gallery files are kept from the Phase 2 source package.

## Install (important)

1. Keep your existing Phase 1 and Phase 2 Gallery tables and Storage bucket. Do not delete or recreate them.
2. Open Supabase Dashboard → SQL Editor → New Query.
3. Run `RK_BlogSphere_Gallery_Phase3_Setup.sql` once. It is written as an additive/idempotent migration; it extends `gallery_items`, creates engagement tables and updates Gallery RLS/Storage policies. It does not delete media files or existing gallery records.
4. Deploy the website files from the Complete ZIP to the Netlify site root.
5. Clear browser cache / open a private browser tab and test Gallery.

## Access behaviour

- **Private:** only the uploader and Editor/Admin/Super Admin managers can access it.
- **Shared link:** only a valid unexpired share token can open it for visitors; uploader/managers retain access.
- **Public:** appears in the signed-in Gallery for all signed-in users. Use “Save & Copy Share Link” to create a public viewer link for visitors.
- Contributor/Author can manage their own uploaded items. Editor/Admin/Super Admin can manage all Gallery items.
- Comments are queued for review before public display.

## Download permission note

When downloads are disabled, the Gallery hides its download controls. Since a browser must receive media bytes to display/play the content, this is not DRM and cannot prevent a technically advanced viewer from saving the media stream. Do not mark highly sensitive content as shared/public.

## Validation

JavaScript syntax, key HTML element IDs, CSS inclusion and ZIP integrity were checked locally. Live Supabase RLS, Storage, comments and playback require running the migration and testing in the project's own Supabase/Netlify environment.
================================================================================
FINAL UPDATE SUMMARY (HINDI)
================================================================================
- Website Logo Sync Fix: Logo upload aur save karne par header, footer, favicon,
  aur brand images par naya logo turant apply hota hai aur localStorage cache ke
  zariye page navigation par bhi barkarar rehta hai.
- Super Admin Dedicated Sections: Verified Ticks (sabhi users ki list + alag-alag
  animated tick logos + Super Admin permanent Gold Tick) aur Website
  Maintenance Mode (ON/OFF controls + custom notice + Super Admin bypass)
  alag-alag isolated sections mein kaam karte hain.
- Media Gallery & Viewer: Super Admin role lock ke saath folder-only content
  view, custom RK BlogSphere video player, swipe-gesture PDF book flip reader,
  working fullscreen, aur landscape/portrait orientation support shamil hai.
- Article Writing Studio & Permanent Username: Article aur cover page dono mein
  photo/video upload, non-changeable unique username, aur username login
  support shamil hai.
================================================================================
