RK BLOGSPHERE — RUNNING MESSAGE VISIBILITY FIX

WHY THE SAVED MESSAGES DID NOT APPEAR
The previous shared header tried to read all rows from public.site_settings. The existing setup script did not add a public SELECT policy, so public visitors could not reliably read the saved announcement.

WHAT THIS UPDATE CHANGES
1. Adds a narrowly scoped Supabase RPC: get_public_header_ticker().
2. The RPC returns only header_ticker_items (message text and optional HTTP/HTTPS URL).
3. The public header loads announcements through this RPC independently of the full site_settings query.
4. If the RPC is not deployed or has an error, the default ticker remains visible.
5. Shared header cache version is bumped to v2.

DEPLOYMENT — BOTH STEPS ARE REQUIRED
A. SUPABASE SQL (one time)
   Open Supabase SQL Editor and run:
   RK_BlogSphere_Running_Message_Public_Read_Setup.sql

B. NETLIFY
   Extract the complete ZIP and upload all files/folders from inside it to the site publish root. Do not upload the outer ZIP folder. Keep config.js with the existing public/publishable key only.

THEN TEST
1. Sign in as Super Admin.
2. Open Super Admin → Website Settings → Running Announcement Bar.
3. Add a message and press Save Announcement Bar.
4. Open the public homepage in a private/incognito tab or a different browser and refresh.

SECURITY
This RPC exposes only public announcement messages. It does not grant public SELECT access to site_settings and does not expose secrets. Never store passwords, API keys, or private data in public announcements.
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
