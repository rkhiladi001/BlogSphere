RK BlogSphere — Dashboard Login Fix

समस्या:
Website पर login होने के बाद Reader role के user को Dashboard access नहीं मिल रहा था।
Shared header की NAV_ITEMS और PAGE_ACCESS lists में केवल Contributor, Author, Editor, Admin और Super Admin थे।
इस कारण Supabase session valid होने पर भी Reader को index.html पर redirect किया जा रहा था।

Fix:
1. Dashboard navigation अब सभी signed-in roles के लिए उपलब्ध है: Reader, Contributor, Author, Editor, Admin, Super Admin.
2. Dashboard page access में Reader role जोड़ा गया है।
3. Dashboard पर rolePanel पहले से हर signed-in user का role-specific workspace दिखाता है; Reader को Reader cards और दूसरे roles को उनके अलग tools मिलते हैं।
4. Write, moderation, category administration और Super Admin permissions नहीं बदले गए हैं।
5. common-header.js cache version update किया गया है ताकि browser नया access rule लोड करे।

Supabase URL/key, SQL, schema, policies और user roles में कोई बदलाव नहीं किया गया।

Deploy: इस ZIP की पूरी website Netlify पर deploy करें। Deploy के बाद browser में hard refresh करें या private tab में जाँचें।
