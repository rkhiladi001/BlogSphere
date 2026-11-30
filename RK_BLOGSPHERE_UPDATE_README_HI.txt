RK BLOGSPHERE - MULTIMEDIA GALLERY + BLOG STYLES + SOURCE ZIP BACKUP

IS UPDATE MEIN
1. Header logo ko contain sizing ke saath responsive kiya gaya hai.
2. Gallery ab Super Admin-only hai. Images, videos, audio aur PDF upload/view/download/delete ho sakte hain. Multiple file upload supported hai.
3. Article editor mein H1-H4, font family/size, text/highlight colors, bold/italic/underline, alignment, lists, indent/outdent, clear style, quote, links, images with caption, tables aur divider tools add kiye gaye hain.
4. Super Admin > System Status > Website Source Code Backup se ZIP upload/list/download/delete kar sakte hain. Har upload alag timestamped version ke roop mein store hota hai.

DEPLOYMENT STEPS
1. ZIP extract karein. Andar rkbs_work folder ke files ko website ke Netlify publish root mein upload/replace karein. Existing project ka backup pehle rakhein.
2. Supabase Dashboard > SQL Editor kholein.
3. RK_BlogSphere_Multimedia_Gallery_And_Backup_Setup.sql ka poora code run karein.
4. SQL success ke baad website redeploy/refresh karein. Super Admin account se login karke Gallery aur Super Admin panel test karein.
5. Article editor mein ek draft test karein; preview aur save dono verify karein.

SECURITY NOTES
- Gallery metadata aur Storage bucket RLS policies Super Admin-only set karte hain. Existing custom RLS policies agar alag naam se permissive hain to Supabase Table Editor > Policies aur Storage Policies mein unhe audit karein.
- Source ZIP upload karne se pehle .env, service_role key, passwords, private vault exports, user data aur local secrets hata dein. Browser upload ZIP ke andar ke secrets ko scan nahi karta.
- Database backup source-code ZIP se alag hai. Database export Supabase ke backup/export tools se alag banayein.
- Browser editor formatting ke liye contenteditable/execCommand use karta hai; browser ke hisaab se kuch toolbar behavior thoda alag ho sakta hai.

FILES CHANGED
app.js, common-header.js, common-header.css, gallery.html, gallery.js, phase2-write.html, phase2.js, phase2.css, phase5-admin.html, phase5-admin.js, PHASE6_SOURCE_BACKUP_SETUP.sql
