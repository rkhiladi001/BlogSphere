# RK BlogSphere Advertisement Manager — Hindi Setup

इस update में Super Admin के Website Settings के अंदर Advertisement Manager जोड़ा गया है।

## Features
- HTTPS image/banner advertisements
- Optional click-through link
- Google AdSense publisher ID + ad slot ID integration
- Placements: Header के नीचे, Homepage hero के बाद, Articles page, Footer के ऊपर
- प्रत्येक ad को Enable / Pause / Remove किया जा सकता है
- Mobile responsive ad layouts
- Frontend केवल `get_public_site_ads()` RPC से सीमित public ad fields पढ़ता है। `site_settings` की पूरी table public नहीं की जाती।
- Arbitrary HTML/JavaScript ad snippets स्वीकार नहीं किए जाते।

## Deploy
1. `RK_BlogSphere_Public_Ads_Setup.sql` को Supabase SQL Editor में एक बार Run करें। यह सिर्फ `get_public_site_ads()` RPC बनाता है; कोई table/policy बदलता नहीं है।
2. Complete ZIP की सभी files Netlify पर deploy करें।
3. Super Admin → Website Settings → Advertisement Manager खोलें।
4. Image Ad के लिए HTTPS image URL दें। जरूरत हो तो click-through URL भी दें।
5. AdSense के लिए अपने Google AdSense account से Publisher ID (`ca-pub-...`) और Ad Slot ID डालें। AdSense account/slot approval Google से होना चाहिए।
6. Add Advertisement → Save Advertisements दबाएँ।
7. Public page को hard refresh करें।

## Placements
- Below running message / header: सभी supported public pages पर header के नीचे।
- Homepage after hero: केवल Home page पर।
- Articles page: Articles / Reader page पर।
- Above website footer: supported public pages पर footer से पहले।

## Security & limits
- Ad records `site_settings` के `site_ads` key में उसी existing Super Admin write policy के तहत save होते हैं।
- Public RPC केवल enabled, validated image/AdSense fields और allowlisted placement लौटाता है।
- Public image URLs HTTPS होने चाहिए।
- `SUPABASE_SERVICE_ROLE_KEY` या कोई secret key frontend में न डालें।
- Ad display, impression payment या AdSense approval की गारंटी नहीं है; यह Google/account settings पर निर्भर है।
