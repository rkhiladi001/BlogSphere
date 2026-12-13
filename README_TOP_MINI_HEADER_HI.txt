RK BLOGSPHERE - TOP MINI HEADER UPDATE

WHAT CHANGED
1. Added a compact utility bar above the existing brand header.
2. Moved the Notifications bell, English/Hindi language selector and Light/Dark mode toggle to that mini bar.
3. Added a Log Out button to the mini bar. It is shown only when a user is signed in.
4. Removed the Log Out button from the main brand row; the profile/avatar and guest Sign In / Sign Up control remain there.
5. Kept QR Share in the brand row.
6. Restricted the website language selector to English and Hindi. Existing saved language selection is preserved when it is either English or Hindi.
7. Removed duplicate runtime injection of ios-origin.css. The site pages load it once from their HTML templates.
8. Added final native/flat styling overrides for the header only. Origin/iOS-inspired styling for page content remains enabled; it is not applied to the shared header.

NO DATABASE CHANGE
No SQL migration, Supabase table change or new Edge Function is required for this header update.
Existing sign-in, sign-out, notifications, QR Share and translation request logic is reused.

INSTALLATION
1. Extract the Updated Files ZIP.
2. Upload/replace the included files in the root of your GitHub website repository, keeping their names and folder paths.
3. Commit the changes and allow Netlify to deploy.
4. Open https://rkblogsphere.netlify.app/ and hard refresh / clear the browser cache if the old header is still visible.

IMPORTANT
The Logout control is intentionally hidden for guests because there is no active session to sign out of. Guests continue to see Sign In / Sign Up in the main header.
The mini-header layout is responsive for mobile screens.

TESTING
JavaScript syntax, HTML asset references, header element uniqueness and ZIP integrity were checked locally. The user's live Supabase/Netlify account was not accessed or changed.
================================================================================
FINAL UPDATE SUMMARY (HINDI)
================================================================================
- Website Logo Sync Fix: Logo upload aur save karne par header, footer, favicon,
  aur brand images par naya logo turant apply hota hai aur localStorage cache ke
  zariye page navigation par bhi barkarar rehta hai.
- Super Admin Dedicated Sections: Verified Ticks (sabhi users ki list + alag-alag
  animated tick logos + Super Admin permanent Gold Tick) aur Website
  Maintenance Mode (ON/OFF controls + custom notice + Super Admin bypass)
  alag-alag isolated sections mein kaam karte hain.
- Media Gallery & Viewer: Super Admin role lock ke saath folder-only content
  view, custom RK BlogSphere video player, swipe-gesture PDF book flip reader,
  working fullscreen, aur landscape/portrait orientation support shamil hai.
- Article Writing Studio & Permanent Username: Article aur cover page dono mein
  photo/video upload, non-changeable unique username, aur username login
  support shamil hai.
================================================================================
