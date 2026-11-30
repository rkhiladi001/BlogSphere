RK BlogSphere Phase 4 - Writing Studio incremental update

Changed file: app.js
Adds:
- Local browser recovery for unsaved title, excerpt, content and category (per signed-in user).
- Recovers stored text when opening a blank writing form.
- Article preview in a separate browser tab with escaped text.
- Clears local recovery data after successful save.

Install: back up your existing app.js, replace it with this app.js, then deploy.
Note: recovery is browser-local and is NOT Supabase autosave. Preview displays text-only content and does not render rich HTML.
Test locally; no live deployment/database test has been performed.
