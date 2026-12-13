RK BlogSphere — Phase 1 Core Website Fixes
=========================================

इस पैकेज में आपकी मौजूदा वेबसाइट के structure को बनाए रखते हुए Core Fixes दिए गए हैं। यह पूरा नया website rebuild नहीं है।

मुख्य बदलाव
-----------
1. Shared Supabase client: Header, Home, Articles, Reader, Account, Admin और Analytics scripts अब एक ही page-level client reuse करते हैं। इससे login/logout session state की असंगति कम होती है।
2. Shared Header: Guest के लिए केवल एक “Sign In / Sign Up” control; signed-in user के लिए नाम/role और Log Out। Header में Profile button नहीं है।
3. App auth UI: पुराने duplicate Sign In, Sign Up और My Profile header controls को shared header overwrite नहीं होने देता।
4. Cross-page login return: Gallery/Account जैसे pages से sign-in करने पर login के बाद उसी page पर वापस लौटने का रास्ता जोड़ा गया है।
5. Profile photo: `profile-photos` bucket पर upload, `profiles.avatar_url` में save और header refresh flow जोड़ा/सुधारा गया है।
6. Independent Gallery: Gallery केवल `gallery_images` table और `gallery-images` storage bucket इस्तेमाल करती है; posts/articles से कोई relation/query नहीं है। Gallery को sign-in required private image library बनाया गया है।
7. UI foundation: Large branding header, role navigation, iOS/Origin OS inspired styles और permanent footer/legal links शामिल हैं।
8. पहले से तैयार Home/Dashboard changes को भी package में रखा गया है ताकि पुरानी improvements overwrite न हों।

ZIP में बदली/जोड़ी गई project files
---------------------------------
index.html
 dashboard.html
 style.css
 app.js
 common-header.js
 common-header.css
 config.js
 contact.js
 phase2-reader.js
 phase2.js
 phase3-reader.js
 phase4-account.js
 phase5-admin.js
 phase6-analytics.js
 gallery.html
 gallery.css
 gallery.js
 ios-origin.css
 RK_BlogSphere_Gallery_Profile_Photo_Setup.sql

लागू करने के चरण
-----------------
1. Netlify की वर्तमान deployed website की backup copy रखें।
2. ZIP extract करें।
3. Extract हुई files को website के root folder में उसी नाम की पुरानी files के ऊपर replace करें। Subfolder में न डालें।
4. Supabase Dashboard > SQL Editor खोलें।
5. ZIP में मौजूद `RK_BlogSphere_Gallery_Profile_Photo_Setup.sql` का पूरा code एक बार run करें।
6. Extract हुई website files को Netlify पर deploy करें।
7. Browser में hard refresh करें; Android पर browser cache clear करके website दोबारा खोलें।

महत्वपूर्ण Gallery व्यवहार
-------------------------
Gallery एक standalone image-only library है। इस setup में Gallery images को देखने और download करने के लिए login आवश्यक है। Upload permissions Editor, Admin और Super Admin तक सीमित हैं। Image files private storage में रखी जाती हैं; page login के बाद signed preview और authenticated download बनाता है।

जाँच की स्थिति
-------------
Local static checks पास: 11 JavaScript files की syntax, 21 HTML files की parsing, local link targets, CSS brace balance, single shared auth header और independent/private Gallery code path।

Live Supabase/Netlify test इस पैकेज से नहीं किया जा सकता। SQL को आपके Supabase project में run करने और deploy के बाद real account से login, logout, profile-photo upload और Gallery upload/download test करना जरूरी है। SQL policies यदि आपके existing custom policies से टकराएँ, तो error message साझा करें; service_role/secret key साझा न करें।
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
