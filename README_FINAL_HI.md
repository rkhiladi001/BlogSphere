# RK BlogSphere — Final Consolidated Source

यह ZIP आपकी मौजूदा RK BlogSphere static website का consolidated source है। इसे नया Supabase project बनाने या existing database को replace करने के लिए नहीं बनाया गया है। Existing Supabase URL और publishable/anon key `config.js` में preserve की गई है।

## ZIP में क्या शामिल है

- Phase 1: Home, authentication modal, shared header/footer, public pages, newsletter, theme, scroll-to-top, reading progress और social sharing.
- Phase 2: Articles, writing studio और gallery.
- Phase 3: Reader page और reader interactions.
- Phase 4: My Account, profile, bookmarks, comments और notifications.
- Phase 5: Super Admin dashboard, article controls, role/security/system controls, private vault और rebuilt User Management.
- Phase 6: Analytics and backup UI.
- Supabase User Management migration SQL और protected `rk-user-admin` Edge Function source.
- Password reset page (`reset-password.html`) क्योंकि User Management reset email उसी route पर redirect करता है.

## Deploy करने से पहले

1. GitHub repository / current Netlify project का पूरा backup रखें.
2. ZIP extract करें. इसमें `index.html` सीधे project root में है; `rkbs_work` जैसी extra parent folder नहीं है.
3. पूरा extracted project root GitHub repository के root में replace/merge करें. Netlify पर इसी project root से deploy करें.
4. `config.js` में Supabase Project URL और publishable/anon key पहले से हैं. यहाँ कभी भी `service_role`, secret या database password न डालें.
5. Netlify deploy के बाद Home, Sign In, Articles, Dashboard, Reader, My Account, Super Admin, Gallery और Analytics pages test करें.

## Supabase — existing project ही रखें

### User Management SQL

यदि आपने केवल पहले वाला छोटा SQL चलाया था (जिसमें `p5_user_management_audit` बनाया गया था) और अभी तक `RK_BlogSphere_User_Management_Rebuild_Setup.sql` पूरा migration नहीं चलाया है, तो इस ZIP के root में मौजूद SQL को Supabase → SQL Editor में एक बार चलाएँ. यही SQL `supabase/migrations/202612090001_user_management_rebuild.sql` में भी है.

यदि वही full rebuild migration पहले से सफलतापूर्वक चला चुके हैं, तो इसे दोबारा चलाने की आवश्यकता नहीं है. यह migration legacy `user` role को सुरक्षित रखता है; user rows को जबरदस्ती `reader` में convert नहीं करता. UI legacy `user` को Reader के रूप में दिखाता है.

### Edge Function

1. Supabase Dashboard → Edge Functions → `rk-user-admin` खोलें.
2. इस source ZIP में `supabase/functions/rk-user-admin/index.ts` के source से function code match/update करें और Deploy करें.
3. JWT verification enabled रखें (`supabase/config.toml` में `verify_jwt = true`).
4. Function Secrets में project URL, public key और service role secret configured होने चाहिए. Supported names code में लिखे हैं: `SUPABASE_URL`, `SUPABASE_ANON_KEY` या `SUPABASE_PUBLISHABLE_KEY`, और `SUPABASE_SERVICE_ROLE_KEY` या `SUPABASE_SECRET_KEY`.
5. Service role / secret key केवल Supabase Edge Function Secrets में रहे. इसे `config.js`, frontend JavaScript, GitHub public repo या Netlify frontend environment में expose न करें.

**ध्यान दें:** Frontend ZIP को Netlify पर deploy करने से Edge Function अपने-आप Supabase पर deploy नहीं होता. यदि function उपलब्ध नहीं है, तो User Management केवल RLS-protected `profiles` directory fallback दिखाएगा. Email verification, last sign-in, suspend/reactivate, invitation, role changes, profile edits और activity history चालू करने के लिए ऊपर दिया `rk-user-admin` Edge Function deploy और उसके secrets configure करना आवश्यक है. Fallback में Auth-only जानकारी को अनुमान से Active/Verified नहीं दिखाया जाता.

### Redirect URLs

Supabase Authentication → URL Configuration → Redirect URLs में `https://rkblogsphere.netlify.app/reset-password.html` और invitation redirect `https://rkblogsphere.netlify.app/index.html` allow करें. अपना live domain बदलने पर URLs भी बदलें.

## User Management में शामिल है

- Auth + profile user directory; name/email/username/phone/ID search.
- Reader, Contributor, Author, Editor, Admin, Super Admin role filter and role update.
- Invite member, edit profile, verify email, send password reset email.
- Suspend/reactivate, bulk suspend/reactivate, CSV export, private activity log.
- Dashboard का पुराना direct role editor बंद करके Secure User Management पर भेजा गया है; इससे पुराना रास्ता Edge Function/last-Super-Admin checks को bypass नहीं करता.
- Server-side Edge Function पर हर request में signed-in user और `profiles.role = super_admin` check होता है.
- Last Super Admin demotion, self role/status change और Super Admin suspension पर रोक.
- Permanent delete deliberately नहीं है ताकि authored articles/comments cascade delete न हों.

## Security / data notes

- Browser uses only Supabase publishable/anon key and database RLS.
- Private Auth Admin API calls are made only by the Edge Function using its server-side secret.
- `config.js` में मौजूद publishable key public browser key है; यह service-role key नहीं है.
- User suspension blocks new sign-in/token refresh, but an already-issued access token may remain valid until expiry.
- Email verification action identity verification के बाद ही use करें.
- The current role guard blocks SQL Editor role updates without an authenticated Super Admin context. Role changes should be made from the protected Super Admin User Management flow.

## Test status / limitation

इस source bundle को local archive integrity, JavaScript syntax, TypeScript structural checks, HTML references, and basic CSS balance के लिए validate किया गया है. किसी निजी live Supabase session, Netlify deployment, actual user invite/email delivery, or real account action को यहाँ test नहीं किया गया है. Deploy करने के बाद test users से पहले verify करें.


### User Management Edge Function — Hindi deploy guide

`README_EDGE_FUNCTION_HI.md` में Supabase Dashboard से `rk-user-admin` deploy करने और सुरक्षित keys configure करने के steps दिए गए हैं. Mobile directory cards का responsive CSS भी इस update में है.


## Running Message Bar (Header के नीचे चलने वाला संदेश)
- Website का shared header अब हर मुख्य page पर continuously scrolling announcement bar दिखाता है।
- Default messages अपने-आप दिखेंगे, इसलिए शुरुआत में कोई database setting जरूरी नहीं है।
- Messages बदलने के लिए Super Admin → Website Settings → Running Announcement Bar में message लिखें, वैकल्पिक HTTP/HTTPS link जोड़ें, Add Message दबाएँ और फिर Save Announcement Bar करें।
- एक बार में अधिकतम 30 messages रखे जा सकते हैं। Mobile पर bar responsive है और hover/focus करने पर scroll रुकता है।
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
