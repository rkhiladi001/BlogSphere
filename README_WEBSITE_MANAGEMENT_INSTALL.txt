RK BLOGSPHERE — WEBSITE MANAGEMENT MODULE PATCH
================================================

Included files
--------------
- phase5-admin.html / phase5-admin.js: new Website Management Control Center
- common-header.js: applies the published configuration on pages using the shared header
- RK_BlogSphere_Website_Management_Setup.sql: database tables, policies and RPC functions
- website-custom-page.html / website-custom-page.js: public renderer for pages created in the CMS

What this patch adds
--------------------
1. Global website identity and visual configuration editor.
2. Menu link manager.
3. Homepage section builder (heading, text and optional CTA).
4. Custom page create/edit/delete, draft and publish.
5. Save Draft, Preview Draft, Publish Changes and Discard Draft.
6. Version history with restore-to-draft (does not auto-publish).
7. Public-site application of published name/SEO/menu/homepage settings through the shared header.
8. Custom public page route: website-custom-page.html?slug=your-page-slug

Install
-------
1. BACK UP the current GitHub repository and Supabase database first.
2. In Supabase Dashboard -> SQL Editor, run RK_BlogSphere_Website_Management_Setup.sql.
3. Replace phase5-admin.html, phase5-admin.js and common-header.js in the repository root with the supplied versions.
4. Upload website-custom-page.html and website-custom-page.js to the repository root.
5. In every existing HTML page that loads common-header.js, update its script URL to:
   common-header.js?v=20261214-website-management-v1
   This is required so browsers fetch the new public configuration runtime.
6. Ensure phase5-admin.html loads the matching version of phase5-admin.js and common-header.js. Its script references have already been updated.
7. Commit and push to GitHub, then let Netlify deploy.
8. Sign in as Super Admin -> Website Management.
9. Edit settings, click Save Draft, use Preview Draft, then Publish Changes.
10. Test public home page and create a test custom page before using the feature for important content.

Important compatibility notes
-----------------------------
- This is an integration patch based on the available RK_BlogSphere_Global_Logo_Sync_Fix_v22 archive. That archive contains the Phase 5 admin files and shared header only; it does NOT contain every public HTML page, CSS file, configuration file, article page template or the full original repository.
- The existing Website Settings cards remain intact. The new module adds a separate controlled draft/publish workflow. Existing legacy settings controls still save their own existing settings directly as before.
- Shared navigation, homepage sections, branding colors and SEO settings apply on pages that load the updated common-header.js and have the configured shared site shell. Home sections render on index.html.
- Custom page body is intentionally plain text and rendered with textContent to prevent stored XSS. Rich HTML blocks, media upload, full visual drag-and-drop builder, sitemap generation, and deployment automation are not included in this patch.
- The SQL functions require the existing public.profiles table with a role column and public.site_settings table with key/value columns, as used by the supplied Phase 5 admin files.
- Check the Supabase SQL migration output. Do not deploy if SQL reports an error. Test with a non-admin account to verify all private management writes are denied.

Security
--------
- The module checks Super Admin server-side in SQL for draft save and publish.
- Management version history is Super Admin-only.
- Only published custom pages are available publicly.
- Custom page text is rendered as text, not executed HTML.
- Never place Supabase service_role keys in config.js or browser code.

Rollback
--------
Restore the backed-up copies of phase5-admin.html, phase5-admin.js and common-header.js in GitHub. The new database tables can remain unused; they do not overwrite the existing site content.
