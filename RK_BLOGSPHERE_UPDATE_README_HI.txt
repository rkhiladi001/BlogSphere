RK BLOGSPHERE — DASHBOARD / MODERATION / SIGN-IN / FOOTER / MODE UPDATE
=====================================================================

यह ZIP केवल बदली हुई और नई files रखती है। इसे अपनी पूरी वेबसाइट ZIP की जगह नहीं,
बल्कि मौजूदा project folder के ऊपर merge/replace करना है।

1) NETLIFY FILES
----------------
ZIP extract करें। ZIP के अंदर की files को अपने Netlify site के मौजूदा project
folder में उसी relative path पर copy/replace करें। केवल changed files replace होंगी;
बाकी website files को delete न करें। फिर पूरी project folder को Netlify पर deploy करें।

2) SUPABASE SQL
---------------
Supabase Dashboard → SQL Editor → New Query खोलें।
RK_BlogSphere_Dashboard_Moderation_Setup.sql की पूरी SQL एक बार Run करें।
यह posts table में moderation_note, moderated_by और moderated_at columns जोड़ती है;
मौजूदा articles/posts delete नहीं करती।

3) USER ID SIGN-IN (महत्वपूर्ण)
-------------------------------
Email से Sign In सामान्य Supabase Auth से चलता है। Username/User ID से Sign In और
Username से Password Reset चालू करने के लिए Supabase Edge Function deploy करना जरूरी है:

- Supabase Dashboard → Edge Functions → Deploy a new function
- Function name: rk-username-auth
- ZIP में supabase/functions/rk-username-auth/index.ts के अंदर का पूरा code डालें
- Function deploy करें।

यह function SUPABASE_URL, SUPABASE_ANON_KEY और SUPABASE_SERVICE_ROLE_KEY नाम के
Supabase function secrets पढ़ता है। Supabase के built-in project secrets मौजूद हों तो
उन्हें हटाएं/बदलें नहीं। SERVICE_ROLE_KEY कभी Netlify config.js या browser JavaScript
में न डालें। Function केवल server side पर इसका उपयोग करती है।

यदि Edge Function deploy नहीं है, तो Email login और Email password reset चलते रहेंगे;
Username/User ID login के समय स्पष्ट setup error दिखेगा।

4) PASSWORD RESET
------------------
Supabase → Authentication → URL Configuration में Site URL
https://rkblogsphere.netlify.app रखें। Redirect URLs में यह URL allow करें:
https://rkblogsphere.netlify.app/reset-password.html

Email templates में Password Recovery template enabled होना चाहिए। Reset email link
खोलने पर reset-password.html पर नया password set होगा।

5) ROLE / RLS SECURITY
----------------------
Dashboard और Article Moderation की frontend visibility role-based है। Supabase RLS
ही अंतिम security boundary है। Editor/Admin/Super Admin के पास posts UPDATE permission
होनी चाहिए। अगर moderation update पर RLS error आए तो पूरा error message साझा करें;
बिना आपकी policies देखे कोई broad public UPDATE policy न बनाएं।

6) नया क्या है
--------------
- सभी HTML pages और role panels में एक जैसा responsive footer
- हर page पर Light / Dark / System Default mode selector
- Sign In में Email या Username/User ID
- Forgot Password और Set New Password page
- Role-based Dashboard cards और role-specific statistics
- Article Moderation filters: Pending, Revision Requested, Published, Rejected, All
- Preview, Approve & Publish, Request Changes, Reject तथा moderation notes
- Public Links setting में plain https:// URL को JSON समझकर parse करने की समस्या का fix

जाँच: JavaScript files Node syntax check पास की गई हैं। Live Netlify deployment,
Supabase SQL execution, Edge Function deployment और वास्तविक account/RLS test
इस package बनाने के दौरान नहीं किए गए हैं।
