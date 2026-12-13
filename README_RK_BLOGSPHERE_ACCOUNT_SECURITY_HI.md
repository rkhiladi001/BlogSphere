# RK BlogSphere — Account Security Update (Hindi)

इस update में My Account page पर तीन सुविधाएँ जोड़ी गई हैं:

1. **Two-step verification (Authenticator App / TOTP):** उपयोगकर्ता My Account → Account Security में authenticator app जोड़ सकते हैं। QR code या manual setup key से app configure करें और फिर app का 6-digit code verify करें। Enable होने के बाद अगली बार password sign-in के बाद authenticator code भी जरूरी होगा.
2. **Change password:** उपयोगकर्ता My Account → Account Security में current password देकर नया password सेट कर सकते हैं। नया password कम-से-कम 8 characters का होना चाहिए। Current password भूल गए हों तो Login page का **Forgot password?** link इस्तेमाल करें.
3. **Delete my account:** उपयोगकर्ता केवल अपना account delete कर सकता है। `DELETE MY ACCOUNT` लिखकर confirmation दें। सुरक्षा के लिए recent sign-in (पिछले 10 मिनट) जरूरी है। MFA चालू है तो request AAL2/authenticator verification के बिना स्वीकार नहीं होगी। Last Super Admin अपना account delete नहीं कर सकता; पहले दूसरे Super Admin को नियुक्त करना होगा.

## बहुत जरूरी deletion warning

मौजूदा BlogSphere schema में authored posts और comments account/profile deletion के साथ cascade-delete होते हैं। इसलिए account delete करने पर उस account के articles और comments भी हमेशा के लिए हटेंगे। उपयोगकर्ता के अपने known upload folders (profile photo, article image, Gallery media, ads और Super Admin vault) में मौजूद files भी deletion flow हटाता है। Shared website assets या दूसरे users की files को यह function traverse/delete नहीं करता.

## Update करने का क्रम

### A. GitHub / Netlify frontend files

1. Updated Files ZIP डाउनलोड और extract करें.
2. ZIP में मौजूद files को अपने GitHub repository के उसी root/folder में रखें; `supabase/functions/rk-delete-my-account/index.ts` और `supabase/config.toml` की folder structure वैसी ही रहने दें.
3. GitHub में Commit Changes करें.
4. Netlify deployment complete होने दें.

### B. Supabase में नया Edge Function deploy करें

Netlify ZIP upload करने से Edge Function deploy नहीं होता। इसे Supabase में अलग deploy करना जरूरी है.

1. Supabase Dashboard में project `zyajlhvpccoftutarkot` खोलें.
2. **Edge Functions** में जाएँ और **Deploy a new function → Via Editor** चुनें.
3. Function का नाम ठीक यही रखें: `rk-delete-my-account`.
4. ZIP के `supabase/functions/rk-delete-my-account/index.ts` का पूरा code editor में paste करें और Deploy करें.
5. Function settings में JWT verification enabled (`verify_jwt = true`) रखें.
6. Function runtime में Supabase URL, publishable/anon key और server-side secret/service-role key उपलब्ध होने चाहिए. Function `SUPABASE_URL`, `SUPABASE_ANON_KEY` / `SUPABASE_PUBLISHABLE_KEY` और `SUPABASE_SERVICE_ROLE_KEY` / `SUPABASE_SECRET_KEY` को पढ़ता है. यदि project में ये default values उपलब्ध न हों, तो Edge Function Secrets में `RK_SUPABASE_URL`, `RK_SUPABASE_PUBLISHABLE_KEY` और `RK_SUPABASE_SECRET_KEY` के नाम से सही values सेट करें.

**कभी भी service-role/secret key को `config.js`, Netlify frontend variables, browser code या public GitHub file में न डालें।** Secret केवल Supabase Edge Function Secrets में रहे.

### C. Supabase Auth MFA setting

1. Supabase Dashboard → Authentication → Multi-Factor Authentication खोलें.
2. TOTP / App Authenticator enrollment, challenge और verification disabled न हों.
3. Website पर user अपने account में sign in करके My Account → Account Security → **Set up authenticator app** से setup पूरा कर सकता है.

## User को कैसे इस्तेमाल करना है

- **2FA चालू:** My Account → Account Security → Set up authenticator app → QR scan → 6-digit code → Verify and enable.
- **2FA sign-in:** email/password के बाद authenticator app से नया 6-digit code डालें.
- **2FA बंद:** listed authenticator के Remove button पर क्लिक करें और वर्तमान 6-digit code दें.
- **Password बदलें:** current password, नया password और confirmation भरकर Change password दबाएँ.
- **Account delete:** DELETE MY ACCOUNT लिखकर button दबाएँ. Last Super Admin account सुरक्षित रहेगा.

## महत्वपूर्ण जाँच

- TOTP authenticator app आधारित है; SMS OTP शामिल नहीं है.
- Recovery code feature इस website UI में नहीं जोड़ा गया है. Authenticator का access सुरक्षित रखें; backup के लिए दूसरा trusted device/app configure करना उपयोगी है.
- यदि account deletion foreign-key या Storage ownership error से रुकता है, function account को delete हुआ नहीं बताएगा; Edge Function Logs में error देखें और schema/reference की जाँच करें.
- इस package के JavaScript syntax, inline script syntax, HTML duplicate IDs और ZIP integrity locally जाँचे गए हैं. Live Supabase/Netlify deployment और actual OTP delivery/verification इस environment से test नहीं किए गए.
- Supabase MFA का वास्तविक enforcement server/database policies पर भी निर्भर करता है. इस update में login challenge और website-side assurance guard शामिल है; privileged data को AAL2 तक सीमित करने के लिए अलग RLS policy review आवश्यक है.

## बदली हुई मुख्य files

- `phase4-account.html`
- `phase4-account.js`
- `phase4-account.css`
- `login.html`
- `common-header.js`
- `app.js`
- `phase5-users.html`
- सभी HTML pages में shared header/app cache-version reference
- `supabase/functions/rk-delete-my-account/index.ts` (नया)
- `supabase/config.toml`

इस update के लिए कोई नई SQL migration जरूरी नहीं है.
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
