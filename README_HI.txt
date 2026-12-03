RK BlogSphere - Dashboard Login Session Fix

Files:
- common-header.js
- dashboard.html

What changed:
1. The shared header and app.js now use the same Supabase client instance.
   This prevents independent auth clients from disagreeing about the signed-in session.
2. dashboard.html now uses the shared header mount instead of its old standalone header.
3. Added a version query to the two scripts on dashboard.html to help bypass stale browser cache.

Install:
1. Extract this ZIP.
2. Upload/replace common-header.js and dashboard.html in the website root on Netlify.
3. Publish/deploy the site.
4. On your phone, open https://rkblogsphere.netlify.app/dashboard.html and refresh.
5. If needed, clear the browser cache and sign in again.

Important:
- No SQL change is included.
- This patch is code-reviewed and JavaScript syntax-checked, but not tested against your live Supabase account.
- Do not upload config.js secrets. Keep the Supabase service-role key out of frontend files.
