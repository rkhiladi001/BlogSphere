RK BLOGSPHERE - TWO HEADER UPDATE

This folder contains the RK BlogSphere website with the two-header layout.

HEADER DESIGN
1. Top header: supplied RK BlogSphere logo, website name, tagline, profile button, Sign In / Sign Up or Log Out.
2. Second header: role-based page navigation. On phones it opens with a Menu button.

DEFAULT LOGO
The uploaded logo is saved as rk-blogsphere-header-logo.png. The older logo filenames are also replaced with the same image so existing page logo references continue to work.

DEPLOYMENT
1. Extract this ZIP.
2. Upload all files and folders inside rkblogsphere_roleheader to the Netlify site (not the outer folder itself if you are using manual deploy).
3. Confirm index.html is at the published site's root.
4. Keep config.js configured with the existing Supabase project URL and public/anon key only. Never put the service_role key in browser code.

LOGO UPLOAD IN SUPER ADMIN
The logo upload code is configured for the Supabase Storage bucket named rk-website-assets. The bucket must exist and the policies must allow public logo reads and Super Admin uploads.

NOTE
Role-specific navigation is a user-interface feature. Supabase Row Level Security and database permissions must continue to enforce actual access.
