RK BLOGSPHERE — QR SERVICE, PROFILE SCANNER, SITE QR SHARE & DASHBOARD FIX
===========================================================================

इस update में:
1. QR service call अब qr-service.js से direct Supabase Edge Function endpoint पर जाती है।
   HTTP status/body के अनुसार error का कारण ज्यादा स्पष्ट दिखाई देगा।
2. Supabase Edge Function CORS में दोनों known Netlify origins और Supabase JS
   request headers allow किए गए हैं। Function missing secrets/table errors भी बताती है।
3. My Account/Profile में phone camera से desktop login QR scan करके approve करने का
   feature जोड़ा गया है। यह तभी काम करेगा जब phone उसी RK BlogSphere account में login हो।
4. हर page के shared footer में “Share Website QR” button होगा। इससे official
   https://rkblogsphere.netlify.app/ का QR दिखेगा; Copy, Share और Download विकल्प हैं।
5. Dashboard session bridge अब app.js के same session/profile renderer को use करता है।
   अलग दूसरा role-card renderer नहीं है। Writer cards complete phase2-write.html editor
   खोलते हैं; My Drafts/Review/Category cards dashboard sections पर जाते हैं।

WEBSITE FILES — ROOT FOLDER में REPLACE/ADD करें
------------------------------------------------
Replace:
- app.js
- auth.html
- auth.js
- common-header.js
- common-header.css
- dashboard.html
- dashboard-session.js
- phase4-account.html
- phase4-account.js
- phase4-account.css
- qr-approve.html
- qr-approve.js
- supabase/functions/qr-auth/index.ts (यह public website root में नहीं, Supabase function source है)
Add:
- qr-service.js

config.js को replace नहीं किया गया है। Existing SUPABASE_URL और public/publishable key वही रखें।
Service-role key किसी website file में कभी न डालें।

SUPABASE EDGE FUNCTION DEPLOYMENT — REQUIRED FOR QR LOGIN/SCANNER
-----------------------------------------------------------------
1. Supabase CLI install और login करें, फिर project link करें:
   supabase login
   supabase link --project-ref zyajlhvpccoftutarkot

2. Project root में supplied source path रखें:
   supabase/functions/qr-auth/index.ts

3. Function deploy करें:
   supabase functions deploy qr-auth --no-verify-jwt

   --no-verify-jwt जरूरी है क्योंकि start/poll desktop challenge-token से call होते हैं;
   approve action के अंदर signed-in phone access token admin.auth.getUser() से verify होता है।
   Supabase Dashboard से deploy करें तो qr-auth function के JWT verification को OFF करें।

4. Supabase Dashboard → Edge Functions → Secrets में ये values रखें:
   SITE_URL = https://rkblogsphere.netlify.app
   ALLOWED_ORIGINS = https://rkblogsphere.netlify.app,https://rkblogspher.netlify.app
   SUPABASE_URL = https://zyajlhvpccoftutarkot.supabase.co
   SUPABASE_SERVICE_ROLE_KEY = Supabase का server-side service_role/secret value

   ध्यान: SUPABASE_SERVICE_ROLE_KEY केवल Edge Function Secrets में रहे। इसे Netlify,
   config.js, HTML या किसी public file में न रखें। यदि project में यह secret पहले से है,
   तो उसी को रखें; key को chat में न भेजें। Secrets बदलने के बाद function redeploy करें।

5. QR Login Setup SQL पहले run किया जा चुका हो और qr_login_challenges table मौजूद हो तो
   SQL फिर से run करने की जरूरत नहीं। Table missing हो तो package के पुराने QR setup SQL
   (RK_BlogSphere_QR_Login_Setup.sql) को एक बार run करें।

AUTH URL CONFIGURATION
----------------------
Supabase → Authentication → URL Configuration:
Site URL: https://rkblogsphere.netlify.app
Redirect URL allow-list में:
https://rkblogsphere.netlify.app/**
https://rkblogspher.netlify.app/**

PROFILE QR SCANNER का उपयोग
---------------------------
1. Phone में RK BlogSphere login करके My Account खोलें।
2. “Scan Desktop Login QR” → “Open Camera Scanner” दबाएँ।
3. Camera permission allow करें और desktop Sign In page पर बने QR को scan करें।
4. Profile scanner QR token को verify करके approval request भेजेगा। Desktop पर login पूरा होगा।
5. Scanner केवल RK BlogSphere के trusted Netlify origins पर बने qr-approve.html links स्वीकार करता है।

WEBSITE SHARE QR
----------------
हर page के footer में “Share Website QR” दबाएँ। QR को दूसरे phone से scan करें,
या Copy Link / Share / Download QR चुनें। Share target official website root है।

DASHBOARD FEATURES
------------------
Dashboard का role workspace app.js के verified session/profile state से render होता है।
Reader, Contributor, Author, Editor, Admin और Super Admin के अलग cards दिखेंगे।
Article writing cards phase2-write.html खोलते हैं; drafts, moderation और category cards
सिर्फ उन roles के लिए दिखाई देंगे जिन्हें संबंधित tool access है।

TESTING / LIMITATIONS
---------------------
- Browser JS syntax और ZIP integrity check किए जाएँगे; live Supabase/Netlify deploy इस package
  से अपने-आप नहीं होता। Edge Function deploy और secrets setup user project पर करना जरूरी है।
- Profile camera scanner के लिए HTTPS, camera permission और html5-qrcode CDN का load होना जरूरी है।
- QR pairing केवल phone पर पहले से signed-in user द्वारा approval के बाद complete होती है।
- Website QR में official home URL encode है।
