# RK BlogSphere Gallery — View Button Fix

## इस अपडेट में
- Gallery card का View button सीधे built-in viewer खोलता है और click failure का स्पष्ट status दिखाता है।
- Supabase Storage path से शुरुआती `/` हटाकर legacy `gallery-images` bucket सहित सभी समर्थित bucket विकल्प जाँचे जाते हैं।
- Image/video/audio/PDF elements viewer में attach होने के बाद URL set/load होते हैं, जो Android/mobile browsers पर अधिक भरोसेमंद है।
- View count और engagement requests media rendering को block नहीं करतीं।
- Viewer markup और permissions की छोटी diagnostics जोड़ी गई हैं।
- `gallery.html` में script cache-busting version बदला गया है ताकि पुराने cached `gallery.js` का उपयोग न हो।

## लागू करें
1. Netlify/GitHub वाले मौजूदा website source में `gallery.js` और `gallery.html` को ZIP के versions से replace करें।
2. Deploy करें।
3. Android Chrome में Gallery खोलकर refresh करें; जरूरत पड़े तो site data/cache refresh करें।
4. Super Admin account से किसी image, video, audio और PDF के View button को जाँचें।

## Database
इस targeted View button fix के लिए नया SQL आवश्यक नहीं है। पहले लागू किया गया Gallery Super Admin Access & Performance SQL और Phase 1–4 setup यथावत रखें।

## जाँच की सीमा
JavaScript syntax checks और ZIP integrity checks किए गए हैं। Live Supabase Storage और Netlify पर account/files के साथ वास्तविक playback परीक्षण इस environment से संभव नहीं है। यदि फिर भी content न खुले, viewer में दिखाई देने वाला exact error text भेजें; उससे Storage permission, missing object या unsupported codec को अलग किया जा सकेगा।
