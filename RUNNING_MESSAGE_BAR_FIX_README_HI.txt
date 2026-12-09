RK BLOGSPHERE — RUNNING MESSAGE BAR FIX

समस्या: Super Admin में Running Announcement Bar का विकल्प था, लेकिन shared website header उस setting को render नहीं कर रहा था।

इस update में:
1. सभी website pages पर navigation के नीचे running message strip दिखेगी।
2. Supabase में custom announcements मौजूद हों तो वे दिखेंगे।
3. यदि अभी कोई setting मौजूद नहीं है, तो default welcome message दिखेगा।
4. Super Admin में explicit empty list Save करने पर bar hide होगा।
5. Hover/focus पर animation pause होता है और reduced-motion setting का सम्मान करता है।

पूरा ZIP deploy करने के लिए:
1. ZIP Extract करें।
2. अपने existing project की backup copy रखें।
3. इस ZIP की सभी files को project root में upload/replace करें।
4. पूरा project Netlify पर redeploy करें।
5. Browser में hard refresh करें।

Custom text जोड़ना:
Super Admin → Site Settings → Running Announcement Bar → Message डालें → Add Message → Save Announcement Bar.

यह fix केवल shared header JS/CSS और HTML cache-busting references बदलता है। Supabase schema या keys नहीं बदली गई हैं।
