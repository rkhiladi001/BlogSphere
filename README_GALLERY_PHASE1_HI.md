RK BlogSphere — Gallery Phase 1 (Core Media Library)
===================================================

इस Phase में केवल Gallery के core library functions update किए गए हैं। Website के दूसरे pages, Login, Header/Footer, Dashboard, Ads, Logo और Supabase configuration में बदलाव नहीं किया गया है।

Phase 1 में शामिल सुविधाएँ
-------------------------
1. Image, Video, Audio और PDF की multi-file upload (एक batch में अधिकतम 30 files; प्रत्येक file अधिकतम 50 MB)।
2. Drag & Drop upload और प्रति-file status/progress। किसी एक file के fail होने पर बाकी valid files का upload जारी रहता है।
3. Images, Videos, Audio, PDFs और General के अलग-अलग sections।
4. Folder तथा subfolder creation; subfolders अपने parent section को inherit करते हैं।
5. Folder rename, delete और content को किसी दूसरे folder या Unsorted में move करना।
6. Search: title, file name, description, media type और folder path।
7. Filter: All / Images / Videos / Audio / PDFs और folder filter (parent folder चुनने पर उसके subfolders भी)।
8. Sorting: newest, oldest, name A-Z/Z-A, largest और smallest file।
9. 100 items के paged loading के साथ Load More।
10. पुराने `gallery_images` records को `gallery_items` में idempotent migrate करना; पुराने `gallery-images` bucket files उसी जगह रहते हैं।
11. Gallery image previews lazy signed URL बनाते हैं ताकि page load पर एक साथ सभी thumbnails की requests न जाएँ।

Database update
---------------
Supabase SQL Editor में `RK_BlogSphere_Gallery_Phase1_Setup.sql` एक बार Run करें।
यह current `gallery_items` और `gallery_folders` tables को upgrade करता है, `parent_id` column जोड़ता है, folder parent relation और permissions configure करता है, पुराने image records को दोबारा safe तरीके से migrate करता है, और PostgREST schema cache refresh करता है।

महत्वपूर्ण:
- इससे कोई पुरानी image, folder या Storage object delete नहीं होता।
- SQL को मौजूदा Gallery Database Repair के सफल होने के बाद चलाएँ।
- अगर SQL error आए तो पूरा error साझा करें; Secret/Service Role keys साझा न करें।

Netlify update
--------------
Complete ZIP Extract करके सभी files को website root में replace/deploy करें।
पुरानी website का backup रखें। Deploy के बाद browser cache clear/hard refresh करें।

Permissions
-----------
मौजूदा Gallery access rules को रखा गया है: upload/folder management controls केवल Editor, Admin और Super Admin roles के लिए दिखते हैं। Public/private sharing और built-in media viewer के मौजूदा Phase 2 behavior को नहीं बदला गया।

Testing status
--------------
Local JavaScript syntax, HTML parse, asset references और ZIP integrity checks किए गए हैं। Live Supabase / Netlify upload testing इस environment से संभव नहीं है; SQL run और deploy के बाद वास्तविक user account से upload, folder, move और legacy image display test करना होगा।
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
