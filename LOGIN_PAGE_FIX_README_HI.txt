RK BlogSphere — Login Page Fix

इस अपडेट में login/signup के लिए अलग login.html पेज जोड़ा गया है। Header और Dashboard के Sign In / Sign Up बटन अब उसी पेज पर जाते हैं। इससे login किसी दूसरे पेज के modal या app.js की मौजूदगी पर निर्भर नहीं रहता।

अपडेट में बदली/नई फाइलें:
1. login.html (नई dedicated login/signup page)
2. common-header.js (सभी pages के header login/signup actions)
3. app.js (Dashboard और दूसरे page-level login actions)
4. gallery.js (Gallery download से login redirect)
5. dashboard.html और HTML script cache versions

Supabase config.js और database/SQL को नहीं बदला गया है।

Netlify पर लगाने का तरीका:
1. पूरी ZIP extract करें।
2. Extract किए गए पूरे website folder को Netlify पर deploy करें।
3. Deploy पूरा होने के बाद https://आपकी-site/login.html खोलकर login page जाँचें।
4. Header से Sign In और Dashboard के Sign In बटन भी login.html पर जाने चाहिए।

ध्यान दें: Login page का खुलना और Supabase में सफल login होना अलग बातें हैं। यदि page खुलता है लेकिन sign in के समय error आता है, तो login page पर दिखने वाला exact error भेजें।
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
