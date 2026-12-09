RK BLOGSPHERE — RUNNING MESSAGE BAR DISPLAY / SCROLL FIX (v2)

इस update में केवल shared header ticker से जुड़ी files बदली गई हैं:
- common-header.js: ticker की width को actual pixels में मापता है, छोटे संदेश को viewport भरने के लिए दोहराता है, seamless loop बनाता है और screen resize पर फिर से मापता है। ResizeObserver को बार-बार recreate नहीं किया जाता।
- common-header.css: desktop/mobile height, label width, clipping, readable text, animation distance और reduced-motion accessibility सुधारी गई है।
- सभी HTML pages: common-header.css/js के cache-busting version को v2 किया गया है ताकि browser पुरानी files न चलाए।

INSTALL:
1. मौजूदा project का backup लें।
2. ZIP extract करें।
3. ZIP की files को उसी नाम से अपने project root में replace करें। ZIP में जितनी HTML files हैं, वे cache-busting reference के लिए update की गई हैं।
4. पूरा project Netlify पर redeploy करें।
5. Mobile/desktop पर hard refresh करें।
6. Super Admin → Site Settings → Running Announcement Bar में कम से कम एक संदेश Add करके Save करें।

BEHAVIOUR:
- Setting मौजूद न हो तो default welcome message दिखेगा।
- Admin द्वारा explicit empty array save करने पर bar hide रहेगी।
- छोटा message भी पूरे ticker viewport में लगातार repeat होगा; लंबा message बिना बीच में खाली gap के चलेगा।
- Mouse hover / keyboard focus पर animation pause होगी।
- Device में Reduce Motion preference enabled होने पर text static/readable रहेगा।

इस patch में Supabase schema, database records, config.js, service-role key, login, articles या unrelated page layout नहीं बदले गए। Live Netlify browser testing इस environment में नहीं की गई।
