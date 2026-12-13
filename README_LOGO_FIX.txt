RK BLOGSPHERE — GLOBAL LOGO SYNC + REFRESH FIX
============================================

WHAT WAS FIXED
--------------
1. Restored the missing applySiteLogoToImage() helper. The previous shared
   header called this missing function, which caused a JavaScript ReferenceError
   before the logo could reach the header, footer, sidebar or other placements.
2. Added one logo synchronizer for header, footer, sidebar, mobile and legacy
   logo image elements. It also clears stale srcset/lazy-load attributes that
   could restore an older logo after page refresh.
3. Added a MutationObserver so logos inserted later by page scripts, and scripts
   that try to restore old logo image URLs, are corrected to the saved logo.
4. Removed the second competing site_logo_url read from the general public
   settings query. The public logo RPC is now the single authoritative source,
   preventing an older query/cache value from overwriting the selected logo.
5. Browser local cache is now only a fallback when the server cannot be reached.
   A successful server response with no logo clears the old cache instead of
   resurrecting an old/default logo.
6. The admin upload applies the logo immediately after database verification.
   A transient page refresh error no longer reports an already-saved upload as
   failed.
7. Updated the script cache-busting version in phase5-admin.html.

FILES
-----
- common-header.js
- phase5-admin.js
- phase5-admin.html
- RK_BlogSphere_Logo_Persist_Refresh_Fix.sql

INSTALLATION
------------
A. SUPABASE
   If you already ran the earlier logo SQL setup, you do not need to run it
   again. Otherwise run RK_BlogSphere_Logo_Persist_Refresh_Fix.sql once in
   Supabase Dashboard -> SQL Editor.

B. NETLIFY / GITHUB
   1. Replace common-header.js, phase5-admin.js and phase5-admin.html with
      these files at the same paths in your repository.
   2. IMPORTANT: Every website HTML page that loads common-header.js must use
      this exact new version string in its script URL:
      common-header.js?v=20261213-logo-global-sync-v22
      If other pages keep an older script URL, they will continue showing the
      old header/footer/logo behaviour. Search the repository for
      'common-header.js' and update each versioned reference.
   3. Commit/push to GitHub and redeploy on Netlify.
   4. Open the website in a private/incognito tab once to avoid old cached JS.

C. RE-UPLOAD / VERIFY
   1. Sign in as Super Admin.
   2. Open Website Settings -> Website Logo and upload the desired logo again.
   3. Wait for the confirmed success message.
   4. Refresh the home page, an inner page and the admin page. The same logo
      should be visible in header, footer and logo image placements in sidebars.

IMPORTANT LIMITATION
-------------------
The supplied project ZIP contained only phase5-admin.html, phase5-admin.js
and common-header.js. Other HTML pages were not included, so their script URL
references cannot be edited here. They must be updated as described above.
