RK BlogSphere - Sign In / Sign Up Fix

Is update mein authentication modal par dependency hata kar ek alag auth.html page diya gaya hai.

Replace/Add karne wali files:
1. common-header.js  -> purani file ko replace karein.
2. auth.html         -> website ke root folder mein nayi file add karein.
3. auth.js           -> website ke root folder mein nayi file add karein.

Steps:
1. ZIP extract karein.
2. ZIP ke rkbs_work folder ke andar ki 3 files apne Netlify website project ke root folder mein copy karein.
3. common-header.js ko overwrite/replace karein; auth.html aur auth.js ko add karein.
4. Pura website root folder Netlify par deploy karein (sirf ZIP ko public website par upload na karein).
5. Deploy ke baad https://rkblogsphere.netlify.app/auth.html?mode=login khol kar Sign In test karein.
6. Sign Up test ke liye https://rkblogsphere.netlify.app/auth.html?mode=signup kholien.

Supabase SQL ki zaroorat nahin hai. config.js file ko as-is rakhein aur usmein sirf Supabase Project URL aur public/anon key honi chahiye. Service role key kabhi browser files mein na daalein.

Sign Up form mein sirf Full Name, Email Address aur Password hain. Email confirmation enabled hone par user ko email verify karke Sign In karna hoga.
