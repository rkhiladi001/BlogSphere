# RK BlogSphere Media Gallery - Setup (Hindi)

## नया Gallery क्या करता है?
- Images, videos, audio files और PDF upload
- अलग-अलग folders और sections: Images, Videos, Audio, PDFs, General
- Website के built-in viewer में preview/playback
- Download और public share link
- Share link `gallery-view.html` पर खुलता है; content को external viewer पर भेजने की जरूरत नहीं
- पुराने `gallery_images` records और `gallery-images` bucket को delete/move नहीं किया जाता; migration उन्हें नए Gallery index में शामिल करता है।

## Installation
1. Supabase Dashboard > SQL Editor खोलें।
2. `RK_BlogSphere_Gallery_Media_Library_Setup.sql` की पूरी SQL एक बार Run करें।
3. ZIP की सभी website files Netlify के publish root में deploy करें।
4. Login करके Gallery खोलें। Upload और folder controls Editor, Admin और Super Admin को मिलेंगे (मौजूदा Gallery permission model बरकरार)।

## File limits
- Maximum 50 MB per file.
- Supported images: JPG/JPEG, PNG, WEBP, GIF, AVIF
- Videos: MP4, WEBM, MOV
- Audio: MP3, M4A/MP4 audio, WAV, OGG, WEBM audio, AAC
- Documents: PDF

## Sharing and privacy
- Gallery list private रहती है और signed-in users के लिए है।
- Share button item के लिए public token बनाता है। केवल उसी token वाला item public viewer से खुलता है।
- Share link disable करना हो तो उसके item का `is_public=false` और `share_token=null` कर दें (या Supabase Table Editor से करें)।
- Media bucket private रहता है। Anonymous Storage access केवल active shared item के object के लिए RLS helper द्वारा दिया जाता है।
- Secret/service-role key frontend में नहीं डाली जाती।

## Notes
- PDF viewer browser ke built-in PDF support par depend karta hai; browser support na ho to PDF download karke dekha ja sakta hai.
- MOV/WEBM playback device/browser codec support par depend karta hai; MP4 H.264 sabse compatible hota hai.
- Migration existing `gallery_images` table aur bucket ko drop nahi karta.
================================================================================
FINAL UPDATE SUMMARY (HINDI)
================================================================================
- Website Logo Sync Fix: Logo upload aur save karne par header, footer, favicon,
  aur brand images par naya logo turant apply hota hai aur localStorage cache ke
  zariye page navigation par bhi barkarar rehta hai.
- Super Admin Dedicated Sections: Verified Ticks (sabhi users ki list + alag-alag
  animated tick logos + Super Admin permanent Gold Tick) aur Website
  Maintenance Mode (ON/OFF controls + custom notice + Super Admin bypass)
  alag-alag isolated sections mein kaam karte hain.
- Media Gallery & Viewer: Super Admin role lock ke saath folder-only content
  view, custom RK BlogSphere video player, swipe-gesture PDF book flip reader,
  working fullscreen, aur landscape/portrait orientation support shamil hai.
- Article Writing Studio & Permanent Username: Article aur cover page dono mein
  photo/video upload, non-changeable unique username, aur username login
  support shamil hai.
================================================================================
