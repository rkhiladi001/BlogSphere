RK BLOGSPHERE — ROLE-WISE WORKSPACE UPDATE
==========================================

महत्वपूर्ण: Website का मौजूदा Header और Footer design/markup नहीं बदला गया है। इस ZIP में common-header.css, Footer CSS या Footer replacement script शामिल नहीं है। common-header.js में केवल page-access role list बदली गई है ताकि सही role को सही page मिल सके; Header का visual design और navigation labels नहीं बदले गए हैं। Mode button Header/Footer से अलग floating control है और उसका theme styling मुख्य page content पर लागू होता है।

ROLE-WISE PERMISSIONS
---------------------
Reader:
- Published articles पढ़ना
- Like, bookmark और comment करना
- Saved Articles, Comments और Notifications देखना
- अपना Account/Profile बदलना
- अपना Reader Dashboard खोलना
- Writing, Moderation, Gallery, User Management और Settings का access नहीं

Contributor:
- Reader की सुविधाएँ
- अपने articles का draft बनाना और edit करना
- Articles को review के लिए submit करना
- अपने drafts/submissions और Editorial feedback देखना
- दूसरे users या articles की moderation नहीं

Author:
- Contributor की सभी सुविधाएँ
- अपना article workflow और performance देखना
- Advanced Editor इस्तेमाल करना
- दूसरे authors की moderation नहीं

Editor:
- Author की writing सुविधाएँ
- Article Moderation: preview, approve/publish, request changes और reject
- Category Management
- Super Admin के private controls का access नहीं

Admin:
- Article Moderation और Category Management
- अनुमत content/editorial controls
- User roles बदलने, private Gallery या Super Admin settings का access नहीं

Super Admin:
- सभी role panels और management features
- User और role management
- Website settings, analytics और system tools
- Private Gallery

ZIP में बदलाव
--------------
- dashboard.html: छहों roles के लिए Dashboard workspace और role-gated moderation quick queue.
- article-moderation.html: Editor, Admin और Super Admin के लिए अलग moderation workspace.
- app.js: User ID/Email sign-in, username-based reset request, role-based cards, status filtering, moderation notes और safe article preview.
- common-header.js: केवल page-access allow-list बदली गई है; Header UI/markup नहीं बदला.
- phase2.js: Reader role को Advanced Article Editor से रोका गया है.
- phase4-account.html: Account content के अंदर Dashboard shortcut.
- reset-password.html / reset-password.js: Password recovery link से नया password set करना.
- supabase/functions/rk-username-auth/index.ts: Username से सुरक्षित server-side email lookup; Email browser को वापस नहीं दिया जाता.
- workspace-refresh.css: inner page layout और cards का refresh; Header/Footer selectors शामिल नहीं.
- mode-control.css / mode-control.js: Light, Dark और System mode का floating button.
- gallery.js: Gallery upload notice को Super Admin-only access के अनुसार ठीक किया.
- RK_BlogSphere_Dashboard_Moderation_Setup.sql: moderation_note, moderated_by, moderated_at fields और status index (IF NOT EXISTS).

DEPLOY करने के चरण
------------------
1. ZIP extract करें। अंदर rkbs_work folder की files को अपने मौजूदा website project root में उसी folder path पर copy/merge करें।
2. Existing files के नाम match हों तो केवल ZIP में मौजूद changed files replace करें। Unrelated images, config.js, पुरानी CSS और दूसरी files delete न करें।
3. Header/Footer के पुराने visual files को न बदलें। common-header.js replace करना आवश्यक है क्योंकि उसमें केवल role access map update है; Header का HTML/CSS design वही रहता है।
4. Supabase SQL Editor में RK_BlogSphere_Dashboard_Moderation_Setup.sql एक बार Run करें। यह columns absent होने पर add करेगा; posts delete नहीं करता।
5. Username login/reset के लिए Supabase Edge Function deploy करें: supabase/functions/rk-username-auth/index.ts. Function secrets में SUPABASE_URL, SUPABASE_ANON_KEY और SUPABASE_SERVICE_ROLE_KEY configure होने चाहिए। Service-role key को कभी config.js या browser code में न डालें।
6. Supabase Auth → URL Configuration में Site URL और Redirect URLs में https://rkblogsphere.netlify.app/reset-password.html जोड़ें।
7. अपने पूरे existing website project folder को Netlify पर deploy करें। यह changed-files ZIP अकेले पूरी website नहीं है।

SECURITY / TESTING NOTE
-----------------------
Frontend role checks page controls छिपाने और गलत page खोलने से रोकने के लिए हैं। अंतिम सुरक्षा Supabase RLS policies और protected RPC/Edge Functions से enforce होनी चाहिए। इस package से live Supabase policies की जांच या update नहीं हुई है। यदि Approve/Reject या category action पर RLS error आता है, तो संबंधित policy को अलग से सुरक्षित रूप से ठीक करना होगा।

इस package की JavaScript syntax और ZIP file integrity check की जाएगी; live Netlify deployment, Supabase SQL execution, Edge Function deployment और actual role-account testing इस चरण में नहीं की गई है।
