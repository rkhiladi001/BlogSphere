RK BLOGSPHERE - PUBLIC NAVIGATION, WHITE LOGO, GALLERY PLAYER & ARTICLE EDITOR

IS UPDATE ME:
1) Har page/panel ke shared header me wahi logo use hota hai jo Super Admin ne site_logo_url me upload kiya hai.
2) Header, footer, Home logo, article-card logo, reader logo aur auth logo ke peeche sirf logo image par white background diya hai. Header/footer ki background color nahi badli.
3) Public/guest header me Home, Content, About aur FAQ dikhte hain. Login ke baad Content, About aur FAQ links kisi bhi role panel ke header me nahi dikhte. Footer ke links ko nahi badla gaya.
4) Header ka Write Article button ab feature-rich Advanced Article Editor (phase2-write.html) kholta hai; purane write.html page par bhi Advanced Editor ka shortcut hai.
5) Gallery viewer full-window hai. Image: zoom/rotate/reset. Video/audio: play-pause, seek, mute aur speed. PDF: zoom, fit aur open. Previous/Next/Download aur browser full-screen control bhi hain.
6) Article editor me Undo/Redo, bold/italic/underline/strike, headings, paragraph, alignment, lists, indent/outdent, links, quote, inline image, table, divider, clear-format, focus mode, word/character count, reading-time estimate, preview, draft autosave aur scheduled date ke existing options hain.
7) Gallery purane `gallery_images` rows ke saath `gallery-images` aur `gallery` Storage buckets ki unindexed files bhi check karti hai. Article images wale `blog-images` bucket ko jaanbujhkar scan nahi kiya gaya hai, taaki article content Gallery me mix na ho.

INSTALLATION:
1) ZIP extract karein.
2) `rkbs_fix4` folder ke andar ki files apni website ke ROOT/PUBLISH folder me copy karein aur same naam ki purani files replace karein.
3) Apne existing `config.js`, logo PNGs, Supabase settings aur baaki unchanged website files ko remove na karein.
4) Puri website Netlify par deploy karein (sirf ZIP ko upload na karein).
5) Deploy ke baad website ko hard refresh karein. Mobile Chrome me page reload karke zarurat pade to site cache clear karein.

SQL:
Is UI/player/editor update ke liye naya SQL nahi chahiye. Gallery media upload (video/audio/PDF) ke liye pichhle Gallery Media Repair SQL migration aur Storage policies pehle se successful honi chahiye. Agar Storage bucket listing policy restricted hai to metadata rows phir bhi load ho sakti hain, lekin unindexed files list nahi ho payengi.

NOTES:
- ZIP me shared header asset cache versions ko saare existing HTML pages me update kiya gaya hai; isliye included HTML pages ko bhi replace karein.
- PDF zoom behavior browser ke built-in PDF viewer par depend kar sakta hai.
- Local syntax/HTML checks complete hain. Live Netlify/Supabase deployment test nahi hua hai.
