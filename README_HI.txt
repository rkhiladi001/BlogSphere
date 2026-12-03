RK BlogSphere - Phase 5 null-element guard fix

Problem:
Phase 5 error: Cannot set properties of null (setting 'textContent')

Fix:
- Adds safe DOM text setter for optional dashboard counters/footer year.
- Makes status message and app visibility handling safe when an element is absent.
- Prevents a missing optional HTML element from stopping the whole Super Admin dashboard initialization.

Install:
1. Backup your existing phase5-admin.js.
2. Replace only phase5-admin.js in the website root with this file.
3. Deploy the full website folder to Netlify.
4. Open Super Admin panel, refresh, and test.

No SQL change is required for this JavaScript null-reference fix.
This guards the current JS but does not validate live Supabase RPC permissions or data.
