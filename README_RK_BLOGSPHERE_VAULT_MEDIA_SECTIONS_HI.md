# RK BlogSphere — Secure Vault Media Sections

## क्या नया जोड़ा गया है

1. Super Admin के मौजूदा PIN-protected Secure Vault में **Private Media Library** जोड़ी गई है.
2. पहली बार खुलने पर तीन section cards बनते हैं: Photos, Videos और PDF Documents.
3. Super Admin अपनी जरूरत के अनुसार नए sections बना सकता है; हर section card में file count और description दिखते हैं.
4. हर section में कई photos, videos और PDFs upload किए जा सकते हैं (एक बार में अधिकतम 10; प्रत्येक file अधिकतम 50 MB).
5. Files browser में मौजूदा Vault PIN से AES-GCM encrypted होती हैं, फिर नए private Storage bucket में upload होती हैं.
6. Open / View दबाने पर photo, video या PDF built-in full-screen viewer में decrypt होकर खुलता है. Viewer बंद करने पर temporary preview URL revoke कर दिया जाता है.
7. Section तभी delete होगा जब उसमें कोई media file न हो. Media file delete करने पर पहले encrypted Storage object और फिर metadata हटता है.
8. Media metadata और Storage objects पर Super Admin-only RLS policies हैं. Public bucket/URLs नहीं बनाए गए हैं.

## बदली हुई files

- `phase5-admin.html`
- `phase5-admin.js`
- `phase5-admin.css`
- `RK_BlogSphere_Vault_Media_Sections_Setup.sql`
- `supabase/migrations/202612120002_super_admin_vault_media_sections.sql`
- `supabase/functions/rk-delete-my-account/index.ts`

बाकी website pages, existing credential vault, existing encrypted source ZIP archive system, header/footer, gallery, notifications, ticker, ads और Supabase project URL/key को नहीं बदला गया है.

## जरूरी: पहले Supabase SQL चलाएँ

1. Supabase Dashboard → SQL Editor → New Query खोलें.
2. `RK_BlogSphere_Vault_Media_Sections_Setup.sql` की पूरी सामग्री paste करके Run करें.
3. SQL successful होने के बाद `phase5-admin.html`, `phase5-admin.js`, `phase5-admin.css` और Edge Function file GitHub में update करें.

यह migration नई `super_admin_vault_sections` और `super_admin_vault_media` tables और अलग private bucket `rk-super-admin-vault-media` बनाती है. Existing credential/source ZIP tables या bucket को alter/delete नहीं करती.

## Edge Function को भी update करना जरूरी है

Account deletion के समय नए media bucket में रखी files भी साफ हों, इसलिए ZIP में `supabase/functions/rk-delete-my-account/index.ts` का updated code शामिल है.

Supabase → Edge Functions → `rk-delete-my-account` खोलकर updated `index.ts` deploy करें. Function name वही रखें; नया function न बनाएँ. JWT verification enabled रखें. Secret/service-role key सिर्फ server-side function secrets में रहे, frontend `config.js` में कभी नहीं.

## GitHub / Netlify update

1. Updated ZIP extract करें.
2. ऊपर बताई गई तीन frontend files को website root में replace करें.
3. `supabase/functions/rk-delete-my-account/index.ts` की folder structure वैसी ही रखें.
4. SQL file को Supabase SQL Editor में चलाएँ; इसे Netlify पर upload करना पर्याप्त नहीं है.
5. GitHub में Commit Changes करें और Netlify deploy पूरा होने दें.
6. Super Admin login → Super Admin Panel → Secure Vault खोलें.
7. अपना मौजूदा 8-digit Vault PIN डालें. Photos / Videos / PDF Documents section cards दिखेंगे. किसी card को खोलकर media upload करें और Open / View से test करें.

## File formats & limit

- Images: JPG, JPEG, PNG, WEBP, GIF, AVIF
- Videos: MP4, WEBM, MOV/QuickTime
- Documents: PDF
- अधिकतम 50 MB प्रति file; एक बार में 10 files
- MOV/video playback browser codec support पर निर्भर करता है. यदि codec समर्थित नहीं है तो video preview नहीं चलेगा; supported MP4/H.264 version upload करें.

## Security / limitations

- Media contents Storage में encrypted ciphertext के रूप में रखे जाते हैं. Vault PIN browser से Supabase को नहीं भेजा जाता.
- Preview के लिए file इस browser session में decrypt होती है; इसलिए उसे viewer में दिखाने के लिए memory में अस्थायी URL बनता है. Viewer बंद करने या Vault lock करने पर URL revoke कर दिया जाता है.
- यह DRM नहीं है; जिसे media देखने की अनुमति है, वह technically browser memory से इसकी copy बना सकता है. Vault को केवल निजी content के लिए रखें.
- अगर Supabase में मौजूदा `profiles.role` values `super_admin` / `Super Admin` / `superadmin` में से किसी रूप में हैं, तो policy normalized role check से access देती है.

## Validation

Local JavaScript syntax, duplicate HTML ID, SQL file presence, updated Edge Function syntax structure, and ZIP integrity checks किए गए. Live Supabase Storage/RLS और live Netlify account पर upload/view playback यहाँ से test नहीं किया गया है. इसलिए SQL run और deployment के बाद एक छोटा JPG, MP4 और PDF test जरूर करें.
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
