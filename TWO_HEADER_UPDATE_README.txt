RK BLOGSPHERE - SHARED HEADER LAYOUT

HEADER ORDER
1. Compact top utility bar: Notifications bell, English/Hindi language selector, Light/Dark mode and Log Out (signed-in users only).
2. Brand header: RK BlogSphere logo/name, QR Share and the existing profile/avatar or Sign In / Sign Up control.
3. Role-based navigation bar.
4. Permanent running announcement bar.

HEADER APPEARANCE
The shared header uses the site's standard navy/blue website styling. OriginOS/iOS-inspired styling remains available for page content, but is intentionally overridden for the shared header only by rk-header-native.css.

LOGO
The default logo is rk-blogsphere-header-logo.png. Existing logo filenames remain available for older page references.

DEPLOYMENT
1. Extract this ZIP.
2. Upload all files and folders inside it to the Netlify site (not the outer folder itself if using manual deploy).
3. Confirm index.html is at the published site's root.
4. Keep config.js configured with the existing Supabase project URL and public/anon key only. Never put the service_role key in browser code.

LOGO UPLOAD IN SUPER ADMIN
The logo upload code is configured for the Supabase Storage bucket named rk-website-assets. The bucket must exist and the policies must allow public logo reads and Super Admin uploads.

NOTE
Role-specific navigation is a user-interface feature. Supabase Row Level Security and database permissions must continue to enforce actual access.
