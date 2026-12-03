RK BLOGSPHERE – UPDATE 12

Is update mein:
1) Dashboard login/session fix: config.js ek shared Supabase client banata hai. Header, app.js aur Phase 5 ab wahi session use karte hain. Dashboard page mein rolePanel mount bhi add kiya gaya hai.
2) Old Articles: Articles reader case/space-normalized public status read karta hai. Supplied SQL published/approved/live statuses ko RLS ke through public read allow karta hai; drafts, pending aur rejected ko public nahi karta.
3) Article reading tools: Search, category filter, sort, grid/list, font size, reading width, light/sepia/dark theme, copy/share/print aur reading progress.
4) Admin settings: Website Updates, Running Announcement aur Popup Message/Ad controls Super Admin Website Settings mein add.
5) Header notification bell, moving ticker aur configurable popup ad common header ke through supported pages par render honge.

INSTALLATION
A. Backup rakhein.
B. Supabase SQL Editor mein RK_BlogSphere_Article_Visibility_Announcements_Setup.sql ek baar run karein.
C. ZIP ke rkbs_update12 folder ke files website root mein same names par replace/add karein.
D. Puri website Netlify par deploy karein.
E. Super Admin > Website Settings mein:
   - Website Notifications: ek line per update, format: Title | Message
   - Running Announcement Message: ticker text likhein aur Save karein
   - Popup Message / Advertisement: enable, title, message, optional URL, frequency set karke Save karein
F. Dashboard refresh karke login check karein; role cards logged-in role ke hisab se aayenge.

IMPORTANT
- SQL existing Published rows ke case/space variants normalize karta hai aur public read policy rebuild karta hai. Ye drafts/pending/rejected ko publish nahi karta.
- SQL ke result mein status counts check karein. Agar purane articles ka status draft/pending/rejected ya unknown hai, use manually publish/approve karne se pehle status/approval history verify karein.
- Popup ad browser localStorage ke through chosen frequency tak repeat nahi hota. User browser storage clear karega to popup dobara dikh sakta hai.
- Notifications/ticker/popup settings `site_settings` JSONB table mein save hote hain. Existing `settings_read` public SELECT aur `settings_manage` admin policy required hai.
- QR login ya storage secrets is update ka hissa nahi hain. Service-role key frontend config.js mein kabhi na rakhein.

TESTING
JavaScript syntax, HTML parsing and ZIP integrity checked locally. Live Supabase/Netlify behavior, user session on production, RLS results, and real popup/notification rendering still need deployment testing.
