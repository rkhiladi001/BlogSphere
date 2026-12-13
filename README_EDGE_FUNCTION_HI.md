# RK BlogSphere — rk-user-admin Edge Function deploy (Hindi)

Screenshot में दिख रहे “Auth status unavailable” और disabled account actions का कारण है कि frontend अभी `profiles` fallback इस्तेमाल कर रहा है। Full Auth email, email verification, last sign-in, invite, role change, suspend/reactivate और activity log के लिए यह Edge Function Supabase में अलग से deploy होना चाहिए। Netlify ZIP upload से Edge Function deploy नहीं होता।

## Supabase Dashboard से deploy

1. Supabase Dashboard खोलें और existing project `zyajlhvpccoftutarkot` चुनें।
2. Left menu → **Edge Functions** खोलें।
3. यदि `rk-user-admin` पहले से मौजूद है, उसे खोलें, code editor में `supabase/functions/rk-user-admin/index.ts` का पूरा code replace करें और **Deploy updates** दबाएँ।
4. यदि function मौजूद नहीं है, **Deploy a new function → Via Editor** चुनें, नाम `rk-user-admin` रखें, फिर ZIP के `supabase/functions/rk-user-admin/index.ts` का पूरा code editor में paste करके **Deploy function** दबाएँ।
5. `supabase/config.toml` में `verify_jwt = true` रखा गया है। Existing signed-in Super Admin JWT आवश्यक है।

## Function keys / secrets

Function पहले Supabase द्वारा उपलब्ध `SUPABASE_URL`, legacy `SUPABASE_ANON_KEY` और `SUPABASE_SERVICE_ROLE_KEY` को पढ़ता है; नए projects के `SUPABASE_PUBLISHABLE_KEYS` / `SUPABASE_SECRET_KEYS` maps भी support हैं। यदि किसी key का default environment variable उपलब्ध न हो, तो Edge Function → Secrets में user-defined नामों से ये values जोड़ी जा सकती हैं:

- `RK_SUPABASE_PUBLISHABLE_KEY` = project का publishable key (`sb_publishable_...`)
- `RK_SUPABASE_SECRET_KEY` = project का secret key (`sb_secret_...`)
- `RK_SUPABASE_URL` = project URL (केवल तब, जब default `SUPABASE_URL` उपलब्ध न हो)

**Secret key केवल Edge Function Secrets में रखें।** इसे `config.js`, Netlify frontend, GitHub public repository या किसी chat में paste न करें। Function में service-side key केवल secure server runtime में उपयोग होती है।

## Deploy के बाद जाँच

1. Edge Functions list में `rk-user-admin` को deployed/healthy देखें।
2. Website पर Super Admin account से logout/login करें।
3. User Management → Refresh दबाएँ।
4. यदि ठीक है, banner में Edge Function deployment की चेतावनी हटेगी; email, Auth verification, last sign-in और account status Auth response से भरेंगे।

यदि deploy के बाद भी error हो, Supabase Edge Functions → `rk-user-admin` → Logs में सबसे नया error देखें। Secret values कभी screenshot या chat में न भेजें; केवल error text भेजें।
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
