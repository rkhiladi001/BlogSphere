RK BLOGSPHERE – NOTIFICATION BELL + SIGN IN FIX

Is ZIP mein sirf 2 updated JavaScript files hain:
1. common-header.js – Notification Bell / Header / Sign In click handling
2. app.js – Login / Sign Up modal and auth return handling

INSTALL (Netlify):
1. Pehle current website files ka backup rakh lein.
2. ZIP ko extract karein.
3. Extracted folder se common-header.js aur app.js dono ko apne Netlify site ke publish/root folder mein copy karein.
4. Existing files ko replace/overwrite karein.
5. Dhyan rahe: dono files usi folder mein hon jahan index.html hai.
6. Netlify deploy/publish ke baad website ko mobile browser mein hard refresh karein. Android Chrome mein page kholkar menu (⋮) > Reload; zarurat pade to site data/cache clear karke dobara kholen.

IMPORTANT:
- Is fix ke liye Supabase SQL chalane ki zarurat nahi hai.
- config.js ko change karne ki zarurat nahi hai.
- Notification Bell ka code common-header.js mein bana rahega.
- Supabase connection unavailable hone par bhi Sign In / Sign Up form open hoga; form submit karne par connection ka error dikhaya jayega.
- Supabase service_role/secret key kabhi frontend files mein na daalein.

CHECK:
- Sign In / Sign Up buttons ko modal open karna chahiye.
- Modal form submit par actual Supabase login/signup ke liye network/config sahi hona zaruri hai.
- Live Netlify account par deployment/runtime interaction is environment mein test nahi kiya gaya.
