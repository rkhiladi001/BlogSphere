RK BlogSphere Gallery — Phase 2 Advanced Content Viewer

What changed (Gallery-only):
- Image viewer: zoom in/out, rotate, reset, double-tap/double-click zoom, fullscreen, previous/next within the current filtered/loaded library, and keyboard shortcuts.
- Video viewer: native controls, playback-rate selector, fullscreen.
- Audio viewer: dedicated audio presentation card, native controls, playback-rate selector.
- PDF viewer: embedded browser PDF viewer with its native page navigation, search and zoom controls where supported; open-in-new-tab option.
- Viewer details: filename, folder path, upload date, size and MIME type.
- Public share viewer: matching image/video/audio/PDF controls, metadata, copy/share link and download action.
- Existing Phase 1 upload, folders, search, filters, sort, paging, share and permissions remain in place.

Files changed:
- gallery.html
- gallery.js
- gallery.css
- gallery-view.html
- gallery-view.js

No database migration is required for Phase 2. The existing Phase 1 gallery_items table and get_rkb_gallery_shared_item RPC already provide the fields used here.

Deploy:
1. Extract the complete ZIP.
2. Deploy the site root to Netlify.
3. Clear browser cache or reopen with a hard refresh.

Checks performed: Node syntax checks, required viewer element IDs, HTML references and ZIP integrity. Live Supabase/Netlify media playback has not been tested in the user's account. Actual playback depends on the browser/device codec support; PDF in-browser viewing depends on the browser PDF renderer.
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
