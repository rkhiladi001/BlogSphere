RK BLOGSPHERE – SIGN IN + OLD ARTICLES FIX

Is update mein:
1. Shared header ka Sign In / Sign Up button ab app.js ke document click handler par akela depend nahi karta. App ka login dialog available ho to seedha kholega; dusre pages se index.html par login query ke saath redirect karega.
2. Home feed mein public article statuses case/extra spaces ke saath normalize karke check hote hain: published, approved, live.
3. Home feed query maximum 1000 posts read karti hai aur empty hone par visibility SQL/status check ka clear message dikhati hai.
4. SQL posts ki SELECT policy ko intended role rules ke saath rebuild karta hai. Public ko sirf published/approved/live posts dikhte hain; authors ko apne posts aur editors/admins ko moderation ke liye sab posts read ho sakte hain.

INSTALLATION – STEP BY STEP
A. Apni current website files aur Supabase database ka backup rakhein.
B. Supabase Dashboard > SQL Editor kholein.
C. ZIP ke RK_BlogSphere_SignIn_Old_Articles_Fix.sql ko ek baar run karein.
D. SQL ke Result 1 mein article status counts dekhein. Result 2 mein public articles ki list dekhein.
E. ZIP ke app.js, common-header.js aur config.js ko website ke root folder mein same naam wali files se replace karein.
F. Puri website Netlify par deploy karein.
G. Browser mein https://rkblogsphere.netlify.app/ kholein aur hard refresh karein. Android par page refresh ke baad zarurat pade to browser cache clear karke dobara kholein.
H. Sign In / Sign Up button, login form aur Home page Latest Stories test karein.

IMPORTANT
- SQL draft, pending, rejected ya unknown-status posts ko publish nahi karta.
- Agar SQL Result 1 mein purane articles draft/pending/rejected ya kisi doosre status mein hain, unhe bina verify kiye bulk publish na karein. Sirf sahi articles ko Super Admin/Editor moderation se approve/publish karein.
- SQL existing posts table ki existing SELECT policies ko intended visibility policy se replace karta hai. FOR ALL aur INSERT/UPDATE/DELETE policies ko touch nahi karta.
- config.js mein sirf Supabase public/publishable key honi chahiye. Service-role/secret key kabhi frontend mein na rakhein.
- Ye ZIP aapki Netlify site ko khud deploy nahi karti. Files replace karke Netlify par site deploy karna hoga.

TESTING STATUS
Local JavaScript syntax, SQL text, and ZIP integrity checks kiye ja sakte hain. Aapke live Supabase user session, database RLS aur Netlify deployment ko bina account access ke yahan se confirm nahi kiya ja sakta.
