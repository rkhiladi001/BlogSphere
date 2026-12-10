RK BlogSphere — Shared Website Logo Update

Changes in this update:
1. Header logo now has a white background/backplate, subtle border and rounded corners.
2. Super Admin > Website Logo Upload continues to save the selected image to the existing `site_logo_url` setting.
3. The shared header applies that saved URL to all site-brand images, including header, footer, homepage hero, older page-brand locations and dynamically inserted article-card brand logos.
4. The selected logo is also applied to favicon and Open Graph/Twitter preview image metadata.
5. The standalone login page reads the same `site_logo_url` setting and updates its desktop/mobile brand logos.
6. Updating the logo from Super Admin calls the existing shared header refresh method; no new SQL or Storage bucket is required.
7. Header logo has a white backplate to remain clear against the dark header.

Deploy:
- Extract the complete ZIP and deploy all files to Netlify.
- No Supabase SQL change is needed for this source update.
- Keep the existing `rk-website-assets` bucket and existing Super Admin upload policy.

Only changed files are also included in the updated-files ZIP.
