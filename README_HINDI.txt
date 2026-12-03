RK BlogSphere — Dashboard Blank + Article Moderation Separation Fix

इस अपडेट में Dashboard और Article Moderation को अलग-अलग पेज किया गया है। Notification Bell और हाल के Header/Auth updates को रखा गया है।

ZIP में ये फाइलें हैं:
1. dashboard.html — Dashboard से Moderation Queue हटाई गई है। Loading status अब शुरुआत में दिखेगा, इसलिए JavaScript न चलने पर पेज पूरी तरह blank नहीं रहेगा।
2. article-moderation.html — नया अलग Article Moderation पेज।
3. app.js — Editor/Admin/Super Admin के moderation shortcuts नए पेज पर जाते हैं; permissions के अनुसार queue दिखती है।
4. common-header.js — Article Moderation का Header link अब अलग पेज खोलता है; Editor, Admin और Super Admin तक सीमित है।
5. config.js — मौजूदा Supabase config कायम रखने के लिए, इसे बदलने की जरूरत नहीं है यदि Netlify में config.js पहले से सही है।

NETLIFY INSTALLATION
1. वर्तमान वेबसाइट का backup लें।
2. ZIP Extract करें।
3. इन फाइलों को Netlify publish/root folder में upload करके पुरानी फाइलें replace करें:
   dashboard.html
   article-moderation.html (नई फाइल — इसे root में add करें)
   app.js
   common-header.js
4. config.js केवल तभी replace करें जब आपकी मौजूदा config.js वही Supabase project/public key इस्तेमाल करती हो। अन्यथा अपनी मौजूदा सही config.js रहने दें।
5. पूरी site deploy करें। मोबाइल पर private/incognito tab में जाँचें।

EXPECTED RESULT
- Dashboard में Dashboard/role shortcuts, writer tools, category/user management रहेंगे; Article Moderation queue वहाँ नहीं होगी।
- Header में Article Moderation अलग पेज खोलेगा। यह link Editor, Admin और Super Admin को दिखेगा।
- Direct page access भी common header role check से सीमित है; वास्तविक data/action access पर Supabase RLS लागू रहता है।
- SQL changes की जरूरत नहीं है।

जाँच: JavaScript syntax, HTML structure markers और ZIP integrity स्थानीय रूप से जाँचे गए। Live Netlify/Supabase पर end-to-end परीक्षण नहीं किया गया है। अगर Dashboard पर loading message बना रहता है तो app.js या config.js deployment/network error की जाँच करनी होगी।
