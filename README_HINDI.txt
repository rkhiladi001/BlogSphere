RK BlogSphere – Header Sign In / Sign Up Fix

यह अपडेट Notification Bell और shared header को बनाए रखता है। इसमें केवल common-header.js बदली गई है।

इंस्टॉल करने के चरण:
1. ZIP Extract करें।
2. ZIP के अंदर RK_BlogSphere_Header_Auth_Reliable_Fix/common-header.js खोलें।
3. इस फाइल को अपनी वेबसाइट के Root Folder में मौजूद common-header.js की जगह रखें। Root Folder वही है जहाँ index.html है।
4. Netlify पर पूरी साइट का नया deploy करें (पुरानी साइट की बाकी फाइलें हटाएँ/बदलें नहीं)।
5. वेबसाइट खोलकर मोबाइल ब्राउज़र में Refresh करें।

Sign In / Sign Up अब Home पर redirect करने की जगह उसी पेज पर modal खोलेगा। Login सफल होने पर वही पेज reload होगा ताकि role/header refresh हो जाए। Sign Up में Full Name, Email और Password हैं; username existing Supabase signup trigger के अनुसार generate होगा।

SQL चलाने की जरूरत नहीं। config.js या service_role key में कोई बदलाव न करें।

सीमा: यह ZIP JavaScript स्तर पर syntax-checked है; आपके live Netlify और Supabase खाते से end-to-end login test नहीं किया गया।
