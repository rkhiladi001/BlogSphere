RK BlogSphere — Sign In Compatibility + Stable Running Message Bar Fix

IMPORTANT: This is a CHANGED-FILES patch, not a standalone website. Merge these files into your existing website project root. Do not deploy this patch ZIP alone as the entire Netlify site; your existing app.js and config.js must remain in the project.

What changed:
- common-header.js: moved authentication click handler setup ahead of ticker setup; ticker rendering is isolated and caught; removed resize-observer/rebuild animation logic; awaits the auth modal API.
- common-header.css: fixed-height ticker styling retained; ticker no longer pauses when focused; auth modal gets a z-index above the shared header.
- HTML files: only the common-header CSS/JS cache version is updated so the browser loads the fixed shared assets.

Install:
1. Take a backup of the current GitHub project.
2. Extract this ZIP and copy/replace the included files into the same root paths in your existing project.
3. Do NOT delete or replace app.js, config.js, other page JS/CSS, or Supabase files.
4. Commit/push the merged project and redeploy the full existing project on Netlify.
5. Open the site in Chrome and hard refresh.

No Supabase SQL changes are required. The fix has local JavaScript syntax and ZIP integrity checks; live Netlify/Supabase sign-in has not been test-run from this environment.
