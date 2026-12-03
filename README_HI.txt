RK BLOGSPHERE – DASHBOARD SESSION + QR EDGE FUNCTION FIX
========================================================

IS UPDATE MEIN
--------------
1. Dashboard ke liye ek independent session bridge add kiya gaya hai. Ye
   shared Supabase browser session ko dobara read karke Sign In welcome card
   ko hide aur role-based workspace ko show karta hai.
2. Role ke hisaab se Reader, Contributor, Author, Editor, Admin aur Super
   Admin ke dashboard shortcut cards render hote hain.
3. QR Login ke browser error ko zyada useful banaya gaya hai.
4. qr-auth Edge Function mein strict allow-list CORS add kiya gaya hai.
   Production URL ke saath screenshot mein dikhne wala legacy alias bhi allow
   hai: https://rkblogspher.netlify.app

WEBSITE FILES REPLACE
---------------------
1. dashboard.html
2. auth.js
3. dashboard-session.js (nayi file)

In files ko Netlify website ke root folder mein upload/replace karein.
app.js, config.js, common-header.js, CSS aur Gallery files ko is update ke
liye replace karna zaroori nahi hai.

QR EDGE FUNCTION UPDATE (ZAROORI)
---------------------------------
QR Login tabhi chalega jab Supabase mein qr-auth function deployed ho.
1. Is ZIP se supabase/functions/qr-auth/index.ts ko apne project mein isi
   folder structure ke saath rakhein.
2. Supabase CLI se deploy karein:
   supabase functions deploy qr-auth --no-verify-jwt
3. Supabase Dashboard > Edge Functions > qr-auth > Secrets mein ye values
   confirm karein:
   SITE_URL = https://rkblogsphere.netlify.app
   ALLOWED_ORIGINS = https://rkblogsphere.netlify.app,https://rkblogspher.netlify.app
   SUPABASE_SERVICE_ROLE_KEY = project ka service role secret (sirf server-side)
4. SUPABASE_URL bhi function environment mein available hona chahiye.
5. QR login table pehle banayi ja chuki hai to SQL dobara chalane ki zaroorat nahi.
   Agar table missing ho, pichhle package ka RK_BlogSphere_QR_Login_Setup.sql
   ek baar run karein.
6. Browser mein auth page hard refresh karein aur QR dubara generate karein.

IMPORTANT SECURITY
------------------
- Service role key ko config.js, Netlify frontend variables, HTML ya chat mein
  kabhi na daalein.
- --no-verify-jwt sirf is function ke liye hai; function khud phone session ko
  approve action par validate karta hai.
- ALLOWED_ORIGINS mein sirf apne actual website origins rakhein.

TEST
----
- JavaScript syntax check aur ZIP integrity check ki gayi.
- Live Netlify/Supabase deployment is package se automatically nahi hota.
- Agar QR error rahe, Supabase Edge Functions > qr-auth > Logs ka latest error
  text share karein; secrets ya keys share na karein.
