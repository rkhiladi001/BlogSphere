RK BlogSphere – Performance Update (10 Dec 2026)

इस update में केवल loading/performance से जुड़े बदलाव किए गए हैं। Login flow, Header/Footer design, About/FAQ/Contact visibility rule, role permissions, Supabase schema और बाकी features को बदलने का उद्देश्य नहीं है।

क्या optimize हुआ:
1. दोनों default logo PNG files का resolution 1672x941 से 1000x563 किया गया और PNG optimize किया गया। दोनों assets लगभग 1.04 MB से घटकर लगभग 63.5 KB प्रत्येक हुए। Existing filenames वही रखे गए हैं, इसलिए references नहीं बदलते।
2. Shared header के public ticker RPC, public logo RPC और सीमित site-settings query अब parallel चलती हैं। पहले ये serial चलती थीं।
3. Header initialization में settings और notifications requests parallel चलती हैं। Notifications query में केवल UI में इस्तेमाल होने वाले columns लिए जाते हैं।
4. Dynamic logo MutationObserver अब हर inserted subtree के सभी images scan नहीं करता; केवल known logo selectors scan करता है।
5. Login page पर duplicate site-logo RPC हटाई गई है। Shared header login page के brand logos भी update करता है।
6. Supabase CDN और project host के लिए preconnect/dns-prefetch hints जोड़े गए हैं।
7. common-header.js cache version बदला गया है ताकि browser पुरानी script न रखे।

Deploy:
Complete ZIP extract करके सभी files Netlify पर deploy करें। कोई SQL migration या Supabase setting बदलने की आवश्यकता नहीं है।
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
