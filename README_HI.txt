RK BlogSphere — Combined Bug-Fixed Changed Files
================================================

इस ZIP में आपके अपलोड किए गए website UI, role-panel, writing-studio और support-page changes को एक साथ रखा गया है। यह मौजूदा वेबसाइट का replacement project नहीं है; यह changed-files package है।

इस अपडेट में ठीक किए गए मुद्दे
------------------------------
1. Header का Sign In / Sign Up अब shared header से सीधे app.js के openLogin/openSignup functions को call करता है। जिन pages पर app.js नहीं है, वहाँ Home login modal तक redirect होता है। Logout action भी एक ही बार execute होता है।
2. Home feed में posts की status filtering अब `.eq('status', 'published')` इस्तेमाल करती है, जो बाकी Articles/Reader pages के समान है और PostgreSQL ENUM status column के साथ भी compatible है।
3. Sign-in form active session/profile/header refresh पूरा होने के बाद modal बंद करता है, ताकि authentication error form के अंदर दिख सके।
4. Home page का पहले से मौजूद Refresh button अब articles दोबारा load करता है।

जरूरी publishing व्यवहार
-----------------------
Home page पर केवल `status = published` articles दिखेंगे। Draft, pending-review और rejected articles public Home page पर जानबूझकर नहीं दिखाए जाते। Editor/Admin द्वारा approve/publish होने के बाद article Home feed में आएगा। इस package में RLS या Supabase database policies को ढीला नहीं किया गया है।

Install करने का तरीका (Netlify / GitHub)
----------------------------------------
1. अपनी मौजूदा website/project की backup copy बना लें।
2. इस ZIP को extract करें।
3. Extract हुई files को अपने मौजूदा website root folder में copy करें और matching files को replace करें। Files को किसी नए subfolder में न डालें।
4. जिन files का नाम इस ZIP में नहीं है, उन्हें अपनी मौजूदा project से delete न करें। यह package changed files को combine करता है; यह आपके सभी static assets और untouched scripts का पूरा backup नहीं है।
5. GitHub में changed files commit/push करें या project root से Netlify पर deploy करें। ZIP को अकेले Netlify की पूरी site के रूप में upload न करें।
6. Deploy के बाद website को hard refresh करें और Sign In, Sign Out, Home feed तथा Refresh button test करें।

Supabase
--------
इस fix के लिए कोई नया SQL चलाना आवश्यक नहीं है। मौजूदा Supabase project, tables और RLS policies को जस का तस रखें। यदि article pending status में है तो Editor/Admin से उसे publish कराएँ।

जाँच सीमाएँ
-----------
इस package पर local JavaScript syntax, HTML parsing, CSS brace और ZIP contents checks किए गए हैं। Live Netlify/Supabase login या database query का परीक्षण नहीं किया गया है, इसलिए deploy के बाद वास्तविक account से test करना आवश्यक है।
