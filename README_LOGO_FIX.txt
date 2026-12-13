RK BLOGSPHERE — LOGO REFRESH PERSISTENCE FIX
============================================

WHAT WAS FIXED
--------------
1. Website logo uploads now use the dedicated public Supabase bucket:
   rk-website-assets. The uploader no longer falls back to a private media bucket.
2. The logo URL is saved to site_settings and verified through
   get_public_site_logo before the admin panel reports success.
3. Public pages load the saved logo URL through the public RPC, then try a
   single-setting lookup, and finally use the browser's local cached logo.
4. A stray backtick in phase5-admin.js was removed. It was a JavaScript syntax
   error that prevented the complete admin script from loading.
5. Admin script cache-busting versions were updated in phase5-admin.html.

INSTALLATION
------------
A. SUPABASE (REQUIRED — DO THIS ONCE)
   1. Open your Supabase project dashboard.
   2. Open SQL Editor -> New query.
   3. Open RK_BlogSphere_Logo_Persist_Refresh_Fix.sql from this ZIP.
   4. Copy the complete SQL contents into the SQL Editor and click Run.
   5. The final query should show saved_site_logo_url. NULL is normal if you
      have not uploaded a logo yet.

B. NETLIFY / GITHUB
   1. Replace the existing phase5-admin.html, phase5-admin.js and
      common-header.js with the files from this ZIP, keeping the same paths.
   2. Commit/push the changed files to the GitHub repository connected to
      Netlify, or upload the extracted files to the correct site root if that
      is how your deployment is managed.
   3. Redeploy the site on Netlify.
   4. If your other HTML pages use common-header.js with a versioned URL,
      update that script URL's query version to:
      common-header.js?v=20261213-logo-persist-refresh-v21
      This makes browsers request the updated shared header script.

C. UPLOAD THE LOGO AGAIN
   1. Sign in as Super Admin.
   2. Open Website Settings -> Website Logo.
   3. Upload the logo again and wait for the success message.
   4. Refresh the public website. The saved logo should remain visible.

IMPORTANT
---------
The SQL setup is required for reliable persistence across visitors/devices.
Browser localStorage alone cannot make a logo visible to other visitors or on
another device. This ZIP contains the three supplied website files plus the
required Supabase SQL setup and this installation note.
