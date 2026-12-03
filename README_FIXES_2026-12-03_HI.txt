RK BlogSphere – Is update me badli gayi files

ZIP me sirf changed/new files hain. Sabhi files ko apni website ke root folder me same naam se replace/upload karein.

Files:
- common-header.js / common-header.css / app.js: Header navigation se About, Contact aur FAQ hataye; footer links wahi rakhe; shared footer, Home aur dynamic article cards me active site logo; compact logo sizing.
- phase5-admin.js: missing p5Year element ke karan aane wala null textContent error fix; Gallery Management link ko normal page link rakha.
- auth.html / auth.js: Forgot Password email reset request + reset-link landing screen + Forgot User ID guidance.
- gallery.html / gallery.js / gallery.css: image/video/audio/PDF upload, open/view, previous/next, download, delete; existing metadata rows, legacy URL aur bucket me unindexed files ke liye fallback.
- RK_BlogSphere_Gallery_Media_Repair.sql: Gallery table/bucket ke MIME type aur size limits upgrade; existing rows/files delete nahi hote.

IMPORTANT STEPS:
1. ZIP extract karke rkbs_fix folder ke andar files website root me upload/replace karein.
2. Supabase Dashboard > SQL Editor me RK_BlogSphere_Gallery_Media_Repair.sql ka poora code run karein. Ye old gallery rows delete nahi karta.
3. Supabase Dashboard > Authentication > URL Configuration me Site URL ko https://rkblogsphere.netlify.app rakhein aur Redirect URLs me https://rkblogsphere.netlify.app/auth.html?mode=recovery allow karein. Agar custom preview domain istemal karte hain to use bhi allow karein.
4. Netlify par deploy ke baad browser me hard refresh karein.

USER ID NOTE:
Is site me sign-in ID registered email address hai. Profile username display name hai, login ID nahi. Lost email ko public page par reveal karna secure nahi hai; Forgot User ID panel user ko safe recovery direction deta hai.

GALLERY NOTE:
Gallery page Super Admin ke liye hi rahega. Existing `gallery_images` records ko preserve kiya gaya hai. Jo old records me usable storage_path ya direct URL nahi hai, unka database record delete nahi hota; message me unavailable count dikhaya jayega. Agar purane file objects kisi doosre bucket me hain aur metadata me bucket_id/path save nahi hai, to manually mapping ki zaroorat ho sakti hai.

TEST STATUS:
Files ke JavaScript syntax aur ZIP integrity test kiye gaye. Live Netlify/Supabase deployment par login, email delivery, RLS policies, storage buckets aur existing database rows ko is package se remotely verify nahi kiya gaya.
