RK BLOGSPHERE - GALLERY FOLDER FEATURE

IS UPDATE ME:
1) Super Admin Gallery par naya folder bana sakta hai.
2) All Media, Unfiled aur banaye gaye folders ke beech switch kar sakta hai.
3) Folder select karke ek ya multiple media files upload kar sakta hai.
4) Selected folder ke andar sirf usi folder ki media files show hongi.
5) Purani Gallery media rows folder_id NULL ke saath safe rahengi aur Unfiled section me milengi.
6) Naye folder uploads Storage me <user-id>/<folder-id>/<file> path par save honge.
7) Existing media open, download, delete aur full-window player controls waise hi rahenge.

INSTALLATION:
STEP 1: Supabase SQL Editor kholen.
STEP 2: Is ZIP me diya gaya RK_BlogSphere_Gallery_Folders.sql poora run karein.
STEP 3: ZIP extract karein.
STEP 4: rkbs_fix5 folder ki gallery.html, gallery.css aur gallery.js ko website ROOT folder me same naam ki files se replace karein.
STEP 5: README_HI.txt aur SQL file ko website root me upload karna zaroori nahi hai.
STEP 6: Puri website Netlify par deploy karein aur Gallery page hard refresh karein.

IMPORTANT:
- Ye migration existing gallery_images rows ya Storage files delete nahi karti.
- Purane uploaded media ko automatically kisi naye folder me nahi dala jayega. Wo Unfiled me rahenge.
- Folder create karna aur folder ke andar upload karna Super Admin-only hai.
- Storage policy me pehla path segment user ID hi rehta hai, isliye previous Super Admin Storage policy compatible hai.
- Agar SQL me error aaye to uska exact error text share karein; migration ko andaze se baar-baar run na karein.

CHECKS:
- JavaScript syntax check, HTML reference check aur ZIP integrity check kiye jayenge.
- Live Supabase/Netlify deployment test is package se nahi hota.
