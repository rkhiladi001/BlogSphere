# RK BlogSphere Gallery – Super Admin Access & Performance Fix

इस update में Gallery की access, loading और content viewer ठीक किए गए हैं। बाकी pages, login, dashboard, articles, ads, logo और header/footer की दूसरी सुविधाएँ जानबूझकर नहीं बदली गई हैं।

## क्या ठीक किया गया है

1. Global website navigation से Gallery link हटा दिया गया है। अब Gallery केवल `Super Admin Control Center` के sidebar में `Media Gallery` के रूप में मिलेगी।
2. `gallery.html` को सीधे URL से खोलने पर भी केवल `super_admin` role को access मिलेगा। दूसरे roles Dashboard पर वापस भेजे जाएँगे।
3. Supabase RLS और Storage policies में भी Gallery records, folders और private media को Super Admin-only किया गया है। यह केवल link छिपाने से आगे की database-level सुरक्षा है।
4. Content viewer अब पहले loading state दिखाता है, पुराने `gallery-images` और नए `gallery-media` buckets को क्रम से जाँचता है, और image/video/audio/PDF load errors को स्पष्ट दिखाता है।
5. Gallery अब 24 items प्रति batch लोड करती है। धीमी exact total-count query हटाई गई है और `Load More` से अगली batch आती है। Image previews lazy-load होती हैं और signed URL cache साझा करती हैं।
6. Active shared links token और expiry के अनुसार चलते रहेंगे। Recycle Bin में डाली गई या archived media के पुराने share links नहीं खुलेंगे।

## Setup – इसी क्रम में करें

1. Supabase Dashboard → SQL Editor खोलें। Gallery का Phase 1, Phase 3 और Phase 4 database setup पहले से लागू होना चाहिए। खासकर Phase 4 से `deleted_at` और `archived_at` columns बनते हैं। अगर Phase 4 SQL अभी तक run नहीं किया है, तो पहले `RK_BlogSphere_Gallery_Phase4_Setup.sql` run करें।
2. इसके बाद `RK_BlogSphere_Gallery_SuperAdmin_Access_And_Performance.sql` का पूरा SQL एक बार run करें। यह media files या gallery records delete नहीं करता।
3. अपनी मौजूदा website source के root folder में `RK_BlogSphere_Gallery_SuperAdmin_Performance_Updated_Files.zip` extract करें और same-name files replace करें। इसमें केवल बदली हुई files और setup instructions हैं।
4. Updated source को Netlify पर deploy करें।
5. Super Admin account से login करें → Super Admin Control Center → Media Gallery। किसी दूसरे role से `gallery.html` खोलकर access denial भी जाँचें।

## जरूरी बातें

- Gallery management page/library केवल Super Admin के लिए है। Reader, Contributor, Author, Editor और Admin को navigation link, page access, database listing या private Storage access नहीं मिलेगा।
- पुराने active shared token links ही public/shared viewer के जरिए खुल सकते हैं; private files, expired links, deleted items और archived items नहीं।
- Full source ZIP में उपलब्ध Phase 4 website source और ये बदलाव शामिल हैं। Existing live site update करने के लिए **Updated Files ZIP** इस्तेमाल करना बेहतर है; इससे बाकी files अनावश्यक रूप से replace नहीं होंगी।
- इस पैकेज में JavaScript syntax और ZIP integrity checks किए गए हैं। Live Netlify/Supabase पर login, RLS और media playback का प्रत्यक्ष परीक्षण इस environment से नहीं किया जा सका; deploy के बाद जाँच जरूरी है।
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
