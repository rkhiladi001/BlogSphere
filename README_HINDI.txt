RK BlogSphere – Dashboard / Super Admin Session Sync Fix

यह update Notification Bell और हाल के Header Sign In/Sign Up fix को बनाए रखते हुए Dashboard में गलत Sign In/Sign Up prompt दिखने की समस्या ठीक करने के लिए है।

इस ZIP में 4 files हैं:
- dashboard.html
- app.js
- config.js
- common-header.js

INSTALLATION (Netlify)
1. अपनी मौजूदा पूरी वेबसाइट का backup रखें।
2. ZIP Extract करें।
3. इन चारों files को उस website Root Folder में पुरानी files की जगह रखें जहाँ index.html मौजूद है।
4. बाकी files/folders को न हटाएँ और न बदलें।
5. Netlify पर पूरी site deploy करें। Android browser में नया deploy खुलने के बाद page refresh करें; जरूरत पड़े तो private/incognito tab से जाँचें।

क्या ठीक किया गया:
- Dashboard पर guest Sign In/Sign Up prompt अब valid saved session होने पर hidden रहता है।
- Super Admin role की value को trim/lowercase करके पढ़ा जाता है।
- Dashboard load होने पर साझा Supabase session को दोबारा जाँचा जाता है, जिससे Super Admin panel से लौटने पर delayed session read संभल सके।
- Profile/role load में समस्या हो तो गलत Sign In prompt के बजाय स्पष्ट account/profile status दिखेगा।
- Header account controls auth state बदलने पर refresh होते हैं।
- Notification Bell/ticker/popup code common-header.js में रखा गया है।

SQL चलाने की जरूरत नहीं है। Supabase config में service_role key कभी न डालें।

जाँच: JavaScript syntax और ZIP integrity स्थानीय रूप से जाँची गई। Live Netlify/Supabase account पर end-to-end परीक्षण नहीं किया गया है।
