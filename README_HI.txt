RK BLOGSPHERE - PREMIUM GALLERY VIEWER REPLACEMENT
=================================================

Is package mein Gallery ka purana basic popup viewer replace karke alag-alag
Photo, Video, Audio aur PDF full-screen player interfaces diye gaye hain.
Aapke folder-management aur existing Gallery upload / storage-load code ko
barqarar rakha gaya hai.

INSTALLATION
------------
1. ZIP extract karein.
2. Is folder ki 3 files ko website ke ROOT folder mein upload karke purani
   same-name files replace karein:
      - gallery.html
      - gallery.css
      - gallery.js
3. config.js, style.css, common-header.js, common-header.css aur baaki website
   files ko replace/delete na karein.
4. Puri website Netlify par deploy karein.
5. Browser mein Gallery kholkar hard refresh karein.

FEATURES
--------
PHOTO VIEWER:
- Full-screen dark/neon viewer, photo strip, previous/next
- Zoom, pan (zoom ke baad drag), rotate, fit/reset, slideshow
- Browser-local favorite, share, download, image dimensions/info
- Preview-only filters; original file change nahi hoti

VIDEO PLAYER:
- Native browser playback, seek bar, volume aur fullscreen controls
- Play/pause, +/- 10 seconds, mute, repeat, playback speed
- Picture-in-Picture (supported browser mein), playlist/next video
- Captions sirf tab jab video file mein caption track ho

AUDIO PLAYER:
- Custom audio player, progress, volume, play/pause, previous/next
- Repeat, shuffle, playback speed, track details
- Minimize karke tab ke andar background playback jaari rakh sakte hain
  (browser/tab ko band karne ya system dwara suspend karne par guarantee nahi)

PDF VIEWER:
- PDF.js based page rendering, page thumbnails, page navigation
- Zoom, fit page, fit width, rotate, text search
- Browser-local bookmarks aur private notes
- Open to Print / open original / download
- Agar PDF.js CDN available na ho to browser PDF viewer fallback

IMPORTANT LIMITATIONS
---------------------
- PDF notes aur bookmarks sirf current browser ke local storage mein save hote
  hain. Ye original PDF file mein embed ya Supabase par sync nahi hote.
- PDF text markup (highlight/underline/strikethrough), PDF signing, format
  conversion, page insert/delete/reorder, password changes aur PDF export/edit
  is update mein implement nahi kiye gaye.
- Photo filters sirf viewer preview ko badalte hain; original uploaded image
  modify nahi hoti. True 4K upscaling nahi hota; source file ki original
  resolution hi display hoti hai.
- Video quality selector/casting unavailable hain jab tak multiple renditions
  ya compatible media service na ho. Browser support ke hisaab se controls
  alag dikh sakte hain.
- PDF.js ek CDN se load hota hai. Internet ya CDN unavailable ho to native
  browser PDF viewer fallback use hoga.

DATABASE
--------
Is viewer replacement ke liye naya SQL nahi chahiye. Aapke pehle se run kiye
Gallery folder migration aur folder_id column ko dobara run karne ki zaroorat
nahi hai. Purane Gallery records/storage paths ko delete nahi kiya jayega.

CHECKS
------
- JavaScript syntax check: passed
- HTML parsing and duplicate-ID check: passed
- Gallery element references check: passed
- ZIP archive integrity: checked before delivery
- Live Netlify/Supabase integration test: not performed in this environment
