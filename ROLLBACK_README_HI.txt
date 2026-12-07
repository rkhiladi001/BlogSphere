RK BLOGSPHERE — PREVIOUS VERSION RESTORE (Hindi)
================================================

यह पैकेज 03 Dec 2026 को 13:13 के आसपास उपलब्ध `RK_BlogSphere_Last_Update(1).zip` snapshot से बनाया गया है। यह बाद के Dashboard Moderation Separated Fix, Dashboard Moderation + Sign In + Footer Mode Update और Role-Wise Pages Refresh packages से पहले का snapshot है।

महत्वपूर्ण सीमा:
- यह उपलब्ध saved snapshot है, Netlify की live site से निकाला गया export नहीं।
- इसे restore करने पर 03 Dec 2026 13:13 के बाद के अन्य patches भी हट जाएंगे/उनके बदले इस snapshot की files आएँगी।
- Supabase database में कोई rollback नहीं किया गया है। इस ZIP में मौजूद SQL files को चलाना आवश्यक नहीं है; बिना अलग निर्देश के कोई SQL न चलाएँ।
- Live Netlify deployment यहाँ से नहीं बदला गया है।

सुरक्षित restore:
1. Netlify/GitHub में मौजूदा live source का backup/branch बना लें।
2. ZIP extract करें। अंदर की सभी files और folders को publish root में उसी path पर रखें जहाँ `index.html` है।
3. पहले Netlify Deploy Preview में जाँचें।
4. Home, Articles, Sign In/Sign Up, Dashboard, Write, Account, Gallery और Admin page परीक्षण करें।
5. सब ठीक होने पर ही production deploy करें।

Header/Footer:
यह package पुरानी snapshot की header/footer files भी restore करता है। इसलिए visual layout हाल की updates से पहले जैसा हो सकता है।

Security:
`config.js` में केवल Supabase URL और anon/publishable key रखें। `service_role` या secret key browser files में कभी न रखें।
