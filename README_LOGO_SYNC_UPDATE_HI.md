RK BlogSphere — Website Logo Upload & Global Sync Fix (v2)

This update fixes the end-to-end logo upload path.

1. Creates the dedicated public Supabase Storage bucket `rk-website-assets` (2 MB max; PNG/JPG/WEBP/SVG).
2. Public visitors can read logo objects. Only accounts whose `profiles.role` is `super_admin` can upload, update, or delete logo objects.
3. Adds the narrow public RPC `get_public_site_logo()`; it returns only the `site_logo_url` setting, without exposing all of `site_settings`.
4. Super Admin upload now checks the current session and role, reports missing bucket/RLS errors clearly, saves `site_logo_url`, and updates the current page immediately.
5. Shared header and Login page fetch the selected logo through the public RPC, so it also appears to signed-out visitors when `site_settings` is protected.
6. Header logo white backplate is forced with CSS and inline style.
7. All shared-header and Super Admin JS/CSS cache versions are refreshed.

INSTALLATION (REQUIRED)
A. Open Supabase SQL Editor and run `RK_BlogSphere_Logo_Setup.sql` once. This creates the bucket, scoped Storage policies and public-safe RPC.
B. Deploy all contents of the complete ZIP to the Netlify site root.
C. In Super Admin > Website Settings > Website Logo Upload, upload PNG/JPG/WEBP/SVG up to 2 MB.
D. Reopen the website or hard refresh. The logo is shared across header, footer, homepage brand images, legacy brand images, login/signup and favicon/social preview metadata.

No service-role key is used in browser code. Existing pages and other features are retained.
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
