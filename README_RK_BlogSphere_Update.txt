RK BLOGSPHERE — GALLERY, HOME, HEADER, PROFILE PHOTO & iOS/ORIGIN UI UPDATE

INCLUDED FILES
- common-header.js / common-header.css: shared header, role navigation, one Sign In / Sign Up control, no header Profile button, session-aware account controls, and the footer legal links.
- ios-origin.css: new soft-glass iOS / Origin OS inspired visual style, loaded by common-header.js on pages using the shared header.
- app.js: Home article cards show a small RK BlogSphere logo; article cards open in the same Articles reader; legacy auth fallback no longer creates duplicate login/signup or profile buttons; profile photo modal uses the profile-photos bucket.
- phase4-account.js: updated profile-photo upload and save/verification flow.
- gallery.html / gallery.css / gallery.js: independent image-only Gallery. It queries gallery_images only and does not read or display article/post content. Signed-in users can download. Editor/Admin/Super Admin can upload.
- RK_BlogSphere_Gallery_Profile_Photo_Setup.sql: creates/updates the profile-photos and gallery-images buckets, their storage policies, gallery_images table/policies, avatar_url column, and safe own-profile update/role guard.

INSTALLATION
1. Extract this ZIP.
2. Replace the matching files in the root folder of your existing RK BlogSphere website. Do not delete any other website files.
3. Open Supabase Dashboard > SQL Editor.
4. Open RK_BlogSphere_Gallery_Profile_Photo_Setup.sql, copy the complete SQL and run it once.
5. Upload/deploy the updated website files to your existing Netlify site.
6. Sign in, open My Account, upload a JPG/PNG/WEBP/GIF profile photo (up to 5 MB), and test the Gallery download.

BEHAVIOUR
- Gallery is a separate image library; it has no article/post relation and shows no article title, excerpt, body, or article link.
- Any signed-in role can download Gallery images. Upload controls are limited to Editor, Admin and Super Admin.
- Home article cards open via phase2-articles.html?article=<id>, which uses the same article reader as the Articles page. The article reader contains a small site logo; the shared header logo stays large.
- Guest header: one combined “Sign In / Sign Up” button. The login dialog contains the sign-up switch. Signed-in header: role/name + Log Out; no Profile button.
- Users may update their own profile fields; the SQL trigger blocks non-Super-Admin role changes.

IMPORTANT
- The SQL must be run for profile photo upload to work. Never put a Supabase service_role/secret key in frontend config.js.
- JavaScript syntax, CSS parsing and HTML structure were checked locally. Live Supabase/Netlify integration was not testable from this package, so verify the SQL result and upload/download on your deployed site after publishing.
