# RK BlogSphere — Social Connect Phase 2 (Private Chat)

## इस अपडेट में
- नया अलग `social-chat.html` Private Chats पेज।
- Username से one-to-one chat शुरू करने का विकल्प।
- केवल वही user नई chat शुरू कर सकता है जिसका recipient के साथ accepted follow संबंध हो।
- दोनों chat participants अपने messages पढ़ सकते हैं और reply कर सकते हैं।
- Text-only messages (अधिकतम 4000 characters), unread messages को read mark करना और manual refresh।
- Audio/Video calling शामिल नहीं है।

## Install करने से पहले
1. GitHub repository और Supabase project का backup लें।
2. सुनिश्चित करें कि Phase 1 Social Connect SQL पहले सफलतापूर्वक चल चुका है और `social_profiles` तथा `social_follows` tables मौजूद हैं।

## Supabase SQL
1. Supabase Dashboard → SQL Editor खोलें।
2. `RK_BlogSphere_Social_Connect_Phase2_Chat_Setup.sql` की पूरी सामग्री चलाएँ।
3. सफलता के बाद `social_conversations` और `social_messages` नाम की नई tables बनेंगी।

## Netlify / GitHub
1. ZIP की `social-chat.html`, `social-chat.css`, `social-chat.js` files को उसी website root में upload करें।
2. मौजूदा `common-header.js` या किसी पुराने project file को इस Phase 2 ZIP से replace न करें; Phase 2 ZIP में उन्हें बदलने की जरूरत नहीं है।
3. GitHub commit/push करें और Netlify deploy पूरा होने दें।
4. Login करके `social-chat.html` खोलें।

## महत्वपूर्ण व्यवहार
- नई chat बनाने से पहले accepted follow अनिवार्य है: current user को recipient follow करना चाहिए।
- Chat बन जाने के बाद दोनों participants उसी conversation में reply कर सकते हैं।
- Database RLS participant-only read/write access लागू करता है।
- Messages text-only हैं; कोई audio/video call या media upload इस चरण में नहीं है।
- यह चरण पुराने Articles, Gallery, Admin, Login/Signup या existing database tables को drop/replace नहीं करता।
- Phase 1 में profile search visibility की सीमाएँ अलग हैं; इस Phase 2 को complete private-profile privacy implementation न समझें।

## परीक्षण
1. User A और User B से अलग-अलग accounts पर login करें।
2. User A, User B को follow करे। Public profile पर accepted follow auto-accept होना चाहिए; private profile पर B को request accept करनी होगी।
3. User A, `social-chat.html` में B का username डालकर chat शुरू करे और message भेजे।
4. User B login करके chat refresh करे और reply भेजे।
5. किसी तीसरे account से उन messages को पढ़ने का प्रयास करें; RLS के कारण access नहीं मिलना चाहिए।
