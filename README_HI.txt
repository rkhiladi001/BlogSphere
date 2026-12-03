RK BlogSphere – Shared Header and My Account Password Update

FILES
- common-header.js / common-header.css: shared website header and logo handling used by all pages.
- style.css / ios-origin.css: remove legacy header/logo overrides so all pages and panels use the same shared header styling and normal logo dimensions.
- phase4-account.html / phase4-account.js / phase4-account.css: add My Account > Change Password. The current password is verified before Supabase Auth updates the password.
- HTML files: cache-bust the shared header CSS/JS references so the newest shared header styles load.

INSTALL (Netlify)
1. Extract this ZIP.
2. Copy all files inside this folder into the website root folder, keeping the same filenames, and replace existing files.
3. Deploy the complete website root folder to Netlify.
4. Open the site and hard-refresh (Android Chrome: menu > Reload; if old style remains, clear site cache).
5. Sign in, open My Account, scroll to Change Password, enter current password and new password twice, then tap Update Password.

NOTES
- No SQL migration is needed for password changes; passwords are managed by Supabase Auth, not the profiles table.
- A user who cannot remember the current password should use Forgot Password on the Sign In page.
- This package was syntax/markup checked locally. The live Netlify and Supabase project were not accessed, so final runtime behavior still needs testing after deployment.
