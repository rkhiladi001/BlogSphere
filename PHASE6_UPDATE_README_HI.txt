RK BlogSphere – Requested Updates

Included changes:
1. Shared header logo is reduced to a normal, consistent desktop/mobile size (104x62 desktop, smaller on mobile) and remains contained without cropping.
2. Gallery navigation is visible only to Super Admin. Direct gallery page access is blocked for non-Super-Admin accounts. Gallery upload panel is also Super-Admin-only in the page code.
3. Advanced Write editor adds text color, highlight color, text size and font-family controls. The existing HTML content save path is retained; sanitizer now permits safe FONT color/face/size attributes.
4. Super Admin > System Status includes a source ZIP upload/list/download panel. ZIPs are stored in a private `rk-source-backups` bucket and downloaded through short-lived signed URLs.

IMPORTANT SETUP:
- Before using source ZIP backup feature, run PHASE6_SOURCE_BACKUP_SETUP.sql in Supabase SQL Editor. It creates the private bucket and policies limited to authenticated profiles with role='super_admin'.
- Sign in as Super Admin, open Super Admin > System Status, upload the complete website ZIP. Later download it from the same panel.
- This feature stores backups; it does not automatically create a backup of the live Netlify deployment. Upload the current complete project ZIP manually.
- Gallery front-end access is restricted here. Database table and Storage policies for gallery should also be checked and tightened to Super Admin after reviewing the existing policy list. Do not assume UI hiding alone is database security.
- Keep your current Netlify deployment backup before replacing files. Upload the ZIP contents only after checking your current production source; this recovered bundle is assembled from previous phase packages, not a full verified repository export.

Validation performed: JavaScript syntax checks for common-header.js, gallery.js, phase2.js, phase5-admin.js. ZIP archive integrity checked after packaging. Live Supabase/Netlify end-to-end testing was not performed.
