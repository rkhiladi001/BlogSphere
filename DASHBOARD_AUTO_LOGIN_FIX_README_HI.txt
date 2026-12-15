RK BlogSphere — Dashboard Auto Login Fix (Rechecked)

इस अपडेट में Dashboard के लिए Website के उसी Supabase login session का उपयोग किया गया है।

किए गए सुधार:
1. Dashboard को shared header के शुरुआती role/session check से redirect नहीं किया जाएगा।
2. Dashboard app Supabase listener को session read करने से पहले register करता है।
3. Dashboard page persisted Supabase session restore होने के लिए सीमित समय retry करता है।
4. Signed-in user को उसी role का Dashboard दिखता है; Reader को Reader panel, Contributor/Author को writing panel और Editor/Admin roles को उनके अनुमत tools मिलते हैं।
5. Guest होने पर Sign In prompt दिखाई देता है; login के बाद login.html में saved return path से Dashboard पर वापसी होती है।
6. Dashboard पर session status दिखाई देगा ताकि failure की स्थिति में blank screen न रहे।

Supabase URL/key, tables, SQL, RLS policies और roles को नहीं बदला गया।

Deploy: ZIP extract करके पूरा website root Netlify पर deploy करें। उसके बाद browser में hard refresh/private tab से जाँचें।
Live Netlify/Supabase login इस source environment से test नहीं किया जा सका।
