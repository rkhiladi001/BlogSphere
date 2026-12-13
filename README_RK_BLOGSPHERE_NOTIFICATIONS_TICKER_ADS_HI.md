# RK BlogSphere — Notifications, Running Message Bar और Ads Fix

## इस अपडेट में

1. Header के Notification Bell में current user की website notifications दिखेंगी। Article pending होने पर Editors/Admins को notification, article publish/reject होने पर Author को notification, नया comment आने पर review team को notification और comment approve होने पर commenter को notification मिलेगी। Supabase Realtime चालू होने पर Bell नया update अपने-आप refresh करेगा।
2. Super Admin द्वारा Running Message Bar में जोड़ा गया संदेश save होने के बाद public ticker RPC से verify होगा। SQL service उपलब्ध न होने पर सही error guidance दिखाई जाएगी, झूठा success message नहीं।
3. Ads के लिए public feed verify होगा। Header placement अब shared header/ticker के बाहर render होगा। Image, Video और AdSense placements के लिए existing feature रखा गया है।
4. Existing Gallery, Home, Header design, Footer और अन्य pages की content/layout में कोई redesign नहीं किया गया।

## जरूरी SQL setup

1. Supabase Dashboard खोलें → SQL Editor → New Query.
2. इस ZIP में मौजूद `RK_BlogSphere_Notifications_Running_Message_Ads_Setup.sql` की पूरी सामग्री paste करें.
3. Run दबाएँ. नीचे verification queries results में Running Message, Ads, Notifications count और `rk-ad-media` bucket दिखेंगे.
4. इस corrected SQL version में comments table के `is_hidden` column पर dependency हटा दी गई है। Comment submit होने पर Editor/Admin को notification मिलेगा; comment approval event अभी शामिल नहीं है क्योंकि आपके table में moderation column मौजूद नहीं है।
5. अगर SQL में कोई और error आए तो error का पूरा screenshot भेजें; उसे ठीक किए बिना आगे की configuration न बदलें.

## GitHub / Netlify update

1. `common-header.js`, `ads.js`, `phase5-admin.js` और इस package में दिए गए बदले हुए HTML files को अपने GitHub project के root में उसी नाम से replace करें.
2. SQL file को केवल Supabase SQL Editor में run करना है; उसे website root में upload करना जरूरी नहीं.
3. GitHub में Commit changes करें और Netlify में deploy पूरा होने दें.
4. Website Chrome में खोलकर refresh करें. Android पर पुरानी cache दिखे तो site settings से site data clear करके फिर खोलें.

## Test sequence

- Super Admin → Settings → Running Announcement Bar: एक नया message Add करें → Save Announcement Bar → public homepage खोलकर देखें.
- Super Admin → Advertisement Manager: HTTPS image URL डालें (या image upload करें) → Add Advertisement → Save Advertisements. Placement `Homepage` चुनकर homepage refresh करें.
- Author से एक article `Pending` submit करें. Editor/Admin account के Bell में review notification आना चाहिए. Editor article publish/reject करे; Author के Bell में result notification आना चाहिए.
- किसी article पर comment submit करें. Review team को notification और approve करने पर commenter को notification मिलना चाहिए.

## Important

- Ads image/video upload के लिए `rk-ad-media` bucket और storage policies SQL बनाता है.
- AdSense तभी चलेगा जब valid Google Publisher ID और Ad Slot ID हों तथा AdSense account अनुमोदित हो.
- Notification Bell में केवल signed-in user की personal website notifications query होती हैं; RLS policy भी user_id के आधार पर scoped है.
- Supabase या live Netlify पर इस build को सीधे test करने का access उपलब्ध नहीं था. Local JavaScript syntax और ZIP integrity check किए गए हैं.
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
