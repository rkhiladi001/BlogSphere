# RK BlogSphere — User Management Advanced Controls

यह update आपके मौजूदा RK BlogSphere / Supabase project के लिए है। नया Supabase project नहीं बनाना है। User Management के controls Super Admin panel और अलग `phase5-users.html` दोनों में मिलेंगे।

## Added / updated controls

1. **Delete Account** — किसी दूसरे user का Auth account delete कर सकता है। अपने signed-in Super Admin account को इस panel से delete नहीं किया जा सकता। Last Super Admin account delete नहीं होगा। Delete action में exact `DELETE user@email` confirmation और, यदि Super Admin के account पर MFA configured है, AAL2 verification जरूरी है। User की owned uploads हटाई जाती हैं; posts/comments जैसे linked database records existing foreign-key cascade rules के अनुसार हट सकते हैं। यह permanent action है।
2. **Suspend / Unsuspend** — Supabase Auth ban के जरिए sign-in और token refresh रोकता है। यह user के profile, posts और comments को delete नहीं करता।
3. **Enable / Disable** — `profiles.is_active` flag अलग से बदलता है। Disable होने पर Auth ban लगाया जाता है और login/shared header/Dashboard checks उस account को sign out / block करते हैं। Enable करने पर यदि account अलग से Suspended है तो वह suspended ही रहेगा; पहले Unsuspend करना पड़ेगा। Super Admin accounts Disable नहीं किए जा सकते।
4. **Reset Password** — Supabase Auth के जरिए registered email पर reset link भेजा जाता है। Admin को user का current password दिखाई नहीं देता और न ही plaintext password सेट किया जाता है। Supabase Auth email delivery तथा `reset-password.html` redirect allow-list ठीक configured होनी चाहिए।
5. **Role Change** — Reader, Contributor, Author, Editor, Admin और Super Admin roles; change protected Edge Function के जरिए होता है। अपना role स्वयं नहीं बदल सकते और last Super Admin को demote नहीं किया जा सकता।

## Update करने का क्रम

### Step 1 — Supabase SQL

1. Supabase Dashboard → SQL Editor → New Query खोलें।
2. इस package की `RK_BlogSphere_User_Management_Advanced_Controls_Setup.sql` पूरी paste करके Run करें।
3. यह migration `profiles.is_active` और `profiles.is_suspended` को idempotently ensure करता है। मौजूदा non-null `is_active` values नहीं बदलता। Existing Auth bans को अलग Suspend state के रूप में backfill करने की कोशिश करता है।

### Step 2 — Website files

Updated Files ZIP से files को उसी relative path पर GitHub repository में replace करें। Root की `.html`, `.js`, `.css`, `.sql` files root में ही रहें। `supabase/functions/rk-user-admin/index.ts` और `supabase/migrations/202612120003_user_management_advanced_controls.sql` की folder structure वैसी ही रखें। Commit Changes करें।

### Step 3 — Update existing Edge Function

Netlify deployment Supabase Edge Function deploy नहीं करता। Existing `rk-user-admin` function को update करना जरूरी है:

1. Supabase Dashboard → Edge Functions → `rk-user-admin` खोलें।
2. `supabase/functions/rk-user-admin/index.ts` का पूरा updated code paste करें (या Supabase CLI से deploy करें)।
3. Deploy करें और `verify_jwt = true` बनाए रखें। ZIP में `supabase/config.toml` reference भी दिया गया है।
4. Existing function server-side secrets (Supabase URL, publishable/anon key और secret/service-role key) उसी तरह configured रहने चाहिए। Secret/service-role key कभी भी `config.js` या browser files में न डालें।

### Step 4 — Netlify

GitHub commit के बाद Netlify deployment complete होने दें। Site को refresh करें या Android Chrome में private tab से खोलें।

## Test checklist

- एक test Reader account बनाएं/चुनें।
- Role dropdown से Contributor चुनकर Save Role करें।
- Reset Password दबाएँ और उस email inbox में reset email verify करें।
- Suspend → Unsuspend test करें।
- Disable → Enable test करें। Disable रहते हुए उस test account से login blocked होना चाहिए।
- केवल test account पर Delete Account test करें; exact confirmation text देना होगा।
- Super Admin account, खासकर अंतिम Super Admin, को delete/disable न करें।

## सुरक्षा / सावधानी

- Delete Account irreversible है। Deploy से पहले website/database backup रखें और पहले non-production test user पर जाँचें।
- Account delete होने पर associated content पर असर existing foreign-key cascade rules पर निर्भर करता है। इस project की वर्तमान schema जानकारी के अनुसार authored posts/comments profile deletion पर cascade हो सकते हैं।
- Suspend और Disable अलग हैं। Disabled + Suspended account को Enable करने से केवल Disable हटेगा; account तब तक blocked रहेगा जब तक Unsuspend न किया जाए।
- यदि Edge Function deploy नहीं हुआ तो frontend profile fallback directory दिखा सकती है, लेकिन delete/status/role/password controls काम नहीं करेंगे।
- Reset email न आए तो Supabase Auth SMTP/provider और redirect URL allow-list में `https://rkblogsphere.netlify.app/reset-password.html` जाँचें।

## Validation status

Local JavaScript syntax checks, login inline-script syntax, selected HTML parsing, TypeScript transpile syntax and ZIP integrity checks are included in this build process. Live Supabase Auth, Storage cleanup, RLS and actual email delivery have not been tested against your account from this environment. Supabase SQL and the Edge Function must be deployed in your project before the features become active.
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
