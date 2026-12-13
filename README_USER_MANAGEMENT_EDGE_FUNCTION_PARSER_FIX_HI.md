# RK BlogSphere — rk-user-admin Edge Function Parser Fix

## इस fix में क्या सुधारा गया

1. `rk-user-admin/index.ts` को readable, consistently formatted structure में rewrite किया गया है। TypeScript parser और strict type-check में कोई error नहीं मिला।
2. `Unexpected EOF` का एक आम कारण mobile dashboard editor में code का अधूरा paste होना है। इसलिए अब पूरा file upload/replace करें; screenshot/preview से code copy न करें।
3. Bulk user action में `unknown` values के लिए explicit string narrowing जोड़ी गई है।
4. अलग User Management page अब Edge Function failure का exact response दिखाती है, जिससे केवल “profile fallback” message नहीं दिखेगा।
5. Reset Password button Edge Function offline होने पर भी active रहता है, क्योंकि password reset email Supabase Auth client से सीधे भेजा जाता है। Activity audit best-effort है और reset request को fail नहीं दिखाएगा।
6. Existing action names बनाए रखे गए हैं: `list_users`, `list_activity`, `invite_user`, `update_profile`, `update_role`, `set_status`, `set_enabled`, `delete_user`, `bulk_status`, `verify_email`, `record_activity`.

## सबसे जरूरी: सही Function name

Function का नाम ठीक `rk-user-admin` होना चाहिए। `clever-processor` या कोई दूसरा नाम इस्तेमाल न करें।

## Dashboard में deploy करें

1. Supabase Dashboard खोलें:
   https://supabase.com/dashboard/project/zyajlhvpccoftutarkot/functions/rk-user-admin
2. अगर function पहले से बना है, उसी `rk-user-admin` function के code editor में `index.ts` replace करें। नया function accidentally न बनाएँ।
3. अगर नया create करना पड़े, Function name field में `rk-user-admin` लिखें।
4. Updated `supabase/functions/rk-user-admin/index.ts` को पूरे file के रूप में upload/replace करें। Android clipboard से partial selection paste न करें।
5. `verify_jwt = true` रखें। Project में `supabase/config.toml` में इसका entry पहले से है।
6. Deploy करें और deployment success देखें।

## Required server-side environment

Hosted Supabase Edge Functions में project URL, publishable/anon key और server-only secret/service-role key उपलब्ध होने चाहिए। यदि custom secrets manually set करने की जरूरत पड़े तो ये names उपयोग करें:

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY` या `SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` या `SUPABASE_SECRET_KEY`

Service-role/secret key को `config.js`, HTML या browser code में कभी न डालें।

## Frontend update

Updated ZIP में ये files targeted रूप से बदली गई हैं:

- `phase5-users.js`
- `phase5-users.html`
- `phase5-admin.js`
- `phase5-admin.html`
- `supabase/functions/rk-user-admin/index.ts`

Reset Password button अब fallback mode में भी काम कर सकता है। Role Change, Suspend, Enable/Disable, Delete, Invite और full Auth directory के लिए Edge Function deploy सफल होना जरूरी है।

## Validation

- TypeScript parser diagnostics: 0
- Strict TypeScript check (Deno/Supabase client declarations stubbed): 0 errors
- Frontend JavaScript `node --check`: passed
- Live Supabase deploy/runtime test: इस environment से नहीं किया गया।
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
