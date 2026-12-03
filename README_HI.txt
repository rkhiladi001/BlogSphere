RK BLOGSPHERE - OLD ARTICLES, PUBLIC LINKS, PRIVATE VAULT AND ZIP BACKUPS

इस ZIP में केवल बदली हुई website files और एक Supabase SQL migration है।

FILES TO REPLACE / ADD IN WEBSITE ROOT:
1. phase5-admin.html
2. phase5-admin.js
3. phase5-admin.css
4. common-header.js
5. phase2-reader.js

SUPABASE SQL:
RK_BlogSphere_Old_Articles_Vault_PublicLinks_ZIP_Setup.sql
इसे Supabase Dashboard > SQL Editor में एक बार चलाएँ।

WHAT THIS UPDATE DOES:
- Old article rows whose status is only differently capitalized or has outer spaces
  are normalized to lowercase 'published'. Draft/pending/rejected rows are not promoted.
- Public article read RLS handles lowercase/uppercase/outer-whitespace variants.
- Articles page uses a case-insensitive published status query.
- Public website links can be entered one-by-one, removed, saved to site_settings.value
  as a JSON array, and rendered just before the shared footer.
- Super Admin Private Vault CRUD uses RLS policies for current_user_role()='super_admin'.
- A private Storage bucket is created for website ZIP backups. The Super Admin panel
  supports upload, signed download and delete. ZIP max size is 100 MB.

IMPORTANT SECURITY NOTES:
- The website ZIP bucket is private. It is accessible only to authenticated users whose
  current_user_role() returns 'super_admin'.
- The Private Vault table is protected by RLS, but password_value is not application-level
  encrypted by this feature. For highly sensitive passwords, use a dedicated password manager.
- Never put a Supabase service-role key in frontend files.
- This migration does not delete old posts, existing vault records, or Storage files.

DEPLOY:
1. Keep a copy of your current website as backup.
2. Replace the five website files listed above in the site root.
3. Run the SQL migration once in Supabase SQL Editor.
4. Deploy the complete website folder to Netlify.
5. Login as Super Admin > Super Admin panel > Private Vault & ZIP Backups.

CHECK:
- Articles should be visible again if their prior status meant 'published' but had casing/spaces.
- Public links appear before the website footer after Save Public Links.
- Vault add/list/show/hide/copy/delete requires the SQL migration.
- ZIP upload/list/download/delete requires the private bucket and policies from the SQL migration.

LIVE NETLIFY/SUPABASE TESTING IS NOT PERFORMED FROM THIS PACKAGE.
