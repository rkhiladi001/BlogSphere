RK BLOGSPHERE — RUNNING MESSAGE BAR STABLE HEADER FIX

इस patch में केवल shared header की ticker files और cache-version वाली HTML references बदली गई हैं। बाकी website pages, Supabase schema, config.js और user data नहीं बदले गए हैं।

बदली गई मुख्य files:
- common-header.js
- common-header.css

HTML pages में केवल common-header.js/common-header.css का cache version बदला है, ताकि browser पुराना ticker code cache से न चलाए।

INSTALL:
1. अपने मौजूदा GitHub/website project का backup लें।
2. ZIP को Extract करें। इस ZIP के अंदर की सभी files को अपने website project के उसी root folder में copy/replace करें।
3. सभी files एक साथ upload/commit करें; केवल common-header.js बदलना पर्याप्त नहीं है क्योंकि HTML pages में cache version भी बदला गया है।
4. Netlify पर पूरा project redeploy करें।
5. Android Chrome में site खोलकर page refresh करें। यदि पुराना layout दिखे तो site data/cache clear करके दोबारा खोलें।

इस patch में:
- ticker की height fixed रखी गई है ताकि header उछले/बदले नहीं;
- marquee दो समान cycles पर चलता है और हर loop में exact 50% track दूरी तय करता है;
- unchanged message/settings पर animation को rebuild नहीं किया जाता;
- resize पर ही layout मापा और rebuild किया जाता है;
- hover pause हटाया गया है; keyboard focus पर pause रहता है;
- reduced-motion setting पर animation बंद नहीं होती, धीमी हो जाती है;
- mobile/desktop के लिए अलग fixed dimensions रखे गए हैं।

SUPABASE:
कोई नया SQL नहीं चलाना है। config.js या Edge Function secrets नहीं बदलने हैं।

TESTING:
JavaScript syntax, modified HTML references, CSS brace balance और ZIP integrity check किए गए हैं। Live Netlify/browser पर परीक्षण नहीं किया गया है।
