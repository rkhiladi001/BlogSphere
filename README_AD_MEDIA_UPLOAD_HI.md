# RK BlogSphere Advertisement Manager — Hindi Setup

## Added features
- Image/banner ads: upload PNG, JPG, WEBP, GIF or AVIF (max 10 MB), or paste an HTTPS image URL.
- Video ads: upload MP4, WEBM or MOV (max 50 MB), or paste an HTTPS video URL.
- Uploaded media is stored in a dedicated Supabase Storage bucket named `rk-ad-media`.
- Optional click-through link and text description.
- Google AdSense publisher ID + ad slot integration remains available.
- Placements remain: below header, homepage after hero, articles page and above footer.
- Each ad can be enabled, paused or removed.
- Public pages retrieve only safe advertisement fields through `get_public_site_ads()`; the full `site_settings` table is not made public.
- Video advertisements display with native playback controls and do not autoplay.
- Arbitrary HTML/JavaScript snippets are not accepted.

## Deployment
1. Run `RK_BlogSphere_Ads_Media_Upload_Setup.sql` (or the updated `RK_BlogSphere_Public_Ads_Setup.sql`) once in Supabase SQL Editor. This creates the dedicated `rk-ad-media` bucket, public read policy, Super Admin-only upload/delete policies, and updates `get_public_site_ads()` to return image, video and AdSense records.
2. Extract the complete website ZIP and deploy all files to Netlify.
3. Open Super Admin → Website Settings → Advertisement Manager.
4. Select Image / Banner Ad or Video Advertisement.
5. Choose a file and click Upload Image / Upload Video. The resulting HTTPS URL is filled into the corresponding URL field.
6. Enter title, placement, optional click-through URL; click Add Advertisement, then Save Advertisements.
7. Hard-refresh a public page to see the ad.

## Media limits
- Images: PNG, JPG, WEBP, GIF, AVIF; maximum 10 MB.
- Videos: MP4, WEBM, MOV; maximum 50 MB.
- The Supabase bucket also enforces the maximum file size and MIME type list.

## Security
- The upload UI verifies the signed-in user is Super Admin.
- Storage policies independently require `public.current_user_role() = 'super_admin'` for upload and delete.
- Public read is limited to the dedicated advertisement bucket so visitors can load published media.
- Public ad RPC returns only approved fields for enabled ads; it does not expose all site settings.
- Do not put a service-role/secret key in frontend files.

## Existing functionality preserved
The existing ad setting (`site_ads`), image URL ads, AdSense fields, placements, save/pause/remove behavior, public RPC name, and the rest of the website source remain in place. This update only adds image/video upload and public video rendering support.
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
