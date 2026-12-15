# RK BlogSphere – Final Complete Website Source

यह पूरा source package है। इसमें मूल RK BlogSphere वेबसाइट के सभी मौजूदा source files, Supabase migrations/functions, SQL setup scripts, images, CSS, JavaScript, HTML और documentation शामिल हैं। इसके साथ नवीनतम **Useful Website Links + Social Media Footer Glass** अपडेट merge किया गया है।

## नवीनतम शामिल फीचर

### Card 11 – Useful Website Links
- Website logo URL या PNG/JPG/WEBP/SVG logo upload (अधिकतम 2 MB)
- Logo preview
- पहले से सेव लिंक के लिए Edit, Save Changes, Cancel Edit और Remove
- Footer में website logo के पीछे translucent glass background

### Card 14 – Social Media
- Facebook, Instagram, YouTube, X, WhatsApp, Telegram, LinkedIn, Pinterest, TikTok, Threads, Snapchat, Discord और Reddit
- Social media URL Add, Edit, Remove और Save
- Brand-style SVG icons और customizable glass-effect background
- Shared footer files तथा page cache-version references अपडेट किए गए हैं

## Netlify पर पूरा source deploy करना

1. ZIP extract करें।
2. Extract की गई सभी files और folders को GitHub repository के root में upload करें। Root में `index.html`, `config.js`, `common-header.js`, `phase5-admin.html` आदि सीधे दिखने चाहिए; किसी अतिरिक्त nested folder के अंदर न रखें।
3. GitHub में changes commit करें।
4. Netlify में उसी repository से deploy करें या नया deploy trigger करें।
5. Deploy के बाद browser में hard refresh करें; मोबाइल पर cache clear करके Admin Panel दोबारा खोलना भी उपयोगी है।

## Logo upload की Supabase आवश्यकता

Card 11 का logo upload `rk-website-assets` Supabase Storage bucket इस्तेमाल करता है। अगर यह bucket और इसकी policies पहले से मौजूद हैं, तो SQL दोबारा चलाने की जरूरत नहीं है। अगर bucket missing error आए, तो Supabase Dashboard → SQL Editor में `RK_BlogSphere_Logo_Setup.sql` एक बार run करें। Upload सिर्फ `super_admin` role के लिए है।

Social Media और Useful Website Links के saved values मौजूदा `site_settings` व्यवस्था में सहेजे जाते हैं। इस अपडेट के लिए अलग Social Media SQL migration नहीं है।

## सुरक्षा नोट

- `config.js` में केवल Supabase project URL और publishable/anon client key होनी चाहिए।
- Supabase `service_role` या secret key को कभी भी browser files में न डालें।
- ZIP में शामिल SQL scripts/migrations को एक साथ अंधाधुंध दोबारा न चलाएँ। अपने Supabase project में कौन-सी migrations पहले से apply हैं, उसके अनुसार ही चलाएँ।

## पैकेज जानकारी

- Base source: `RK_BlogSphere_Complete_Website_Source_With_Management_VersionFix.zip`
- Merged update: `RK_BlogSphere_Social_Useful_Links_Merged_Glass_Update.zip`
- इस archive में update files मूल source files पर overlay की गई हैं; यह केवल patch ZIP नहीं है।
