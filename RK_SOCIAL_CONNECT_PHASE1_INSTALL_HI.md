# RK BlogSphere — Social Connect Phase 1 (Hindi)

## इस अपडेट में
- अलग `social-connect.html` सेक्शन और navigation link
- Social Profile (Display Name, Username, Bio)
- Public / Private Profile setting
- Follow / Unfollow relationship initiation (Phase 1 में Follow और request)
- Private Profile के लिए Follow Request Accept / Decline
- Followers / Following counts
- Chat और Calling अभी शामिल नहीं: Chat Phase 2 में; Audio/Video Calling disabled रहेगी।

## Install
1. पहले GitHub Repository और Supabase का backup लें।
2. Supabase Dashboard → SQL Editor खोलें।
3. `RK_BlogSphere_Social_Connect_Phase1_Setup.sql` की पूरी सामग्री चलाएँ।
4. ZIP की नई फाइलें उसी repository path/root में upload करें; मौजूदा समान `common-header.js` को नई copy से update करें।
5. Netlify deploy करें और logged-in user से `social-connect.html` खोलें।

## सुरक्षा और व्यवहार
- सभी Social Connect tables नई और अलग हैं; पुराने tables/records modify या delete नहीं किए जाते।
- Public profile follow trigger द्वारा auto-accept होता है; Private profile follow request pending रहता है।
- Private profile owner ही pending request accept/decline कर सकता है।
- Chat Phase 2 में लागू होगा; policy केवल accepted follow graph पर आधारित होगी: current user द्वारा recipient को follow किया गया होना आवश्यक है।
- Profile listing में अभी display name, username और bio discoverable हैं; Private setting follow-gated private posts/chat access के लिए Phase 2/4 में लागू होगी। यह Phase 1 पूर्ण private profile hiding नहीं है।
- Supabase Realtime chat, storage uploads, notifications और messaging tables इस Phase 1 में शामिल नहीं हैं।
