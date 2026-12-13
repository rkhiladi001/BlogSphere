# RK BlogSphere — Advanced Article Studio

यह update मौजूदा RK BlogSphere वेबसाइट के Writing Studio, article reader और editorial publishing workflow को upgrade करता है। यह नया website या नया Supabase project नहीं बनाता। Existing Supabase project, authentication, roles, posts और बाकी modules को preserve करता है।

## इस update में शामिल सुविधाएँ

### Writing Studio
- Title, subtitle, excerpt, category, language, tags, slug और cover image.
- H1–H6, paragraph/code block, bold, italic, underline, strike, superscript/subscript, alignment, lists, indent/outdent, undo/redo, font family/size, text/highlight color, link/unlink, quote, divider और Find & Replace.
- Image, video, audio और PDF upload/insert; YouTube/Vimeo embeds.
- Image alt text, media width और alignment controls; drag-and-drop media upload और existing public Gallery/media URL paste करके insert.
- Image Carousel, Before/After Image Compare, Table of Contents, Info/Warning box, Key Takeaways, Pros & Cons, FAQ, Product/Review Card, Author Bio Card, Download Button, Related Article block, CTA और restricted/sanitized HTML block.
- Autosave हर 15 seconds, manual Save Draft, Ctrl/Cmd+S save shortcut, duplicate article, word/character/read-time counter, word goal, focus mode और mobile/desktop preview.
- Previous saved article version की revision history और Restore control.

### SEO & publishing
- SEO title, meta description, focus keyword, canonical URL, slug, language, tags, excerpt और Google-style search preview.
- SEO checklist और heading/alt-text reminders.
- Contributor/Author की submissions `pending` review queue में जाती हैं.
- Editor/Admin/Super Admin के लिए Publish Now और Schedule.
- Contributor/Author की schedule request approval queue में जाती है.
- Approved scheduled articles को Supabase Cron हर minute publish कर सकता है.

### Article animations
- Per-block Fade, Fade Up, Slide Left, Slide Right, Zoom और Stagger.
- On Scroll, On Page Load और On Hover triggers.
- Per-block duration और delay.
- Super Admin global settings: enable/disable, default effect, intensity, mobile, image/scroll animation और reduced-motion preference.
- Reader respects device `prefers-reduced-motion` setting.

### Reader experience
- Table of Contents, reading progress, font-size controls, dark reading mode, Read Aloud, Share, Print और related articles.
- SEO title/description, canonical URL और Open Graph metadata dynamically set.

## बदली हुई files

- `phase2-write.html`
- `write.html` (मुख्य Write Article navigation page)
- `phase2.js`
- `phase2.css`
- `phase2-articles.html`
- `phase2-reader.js`
- `app.js` (editorial moderation queue में Schedule approval)
- `common-header.js` (Contributor role navigation/access)
- कुछ existing HTML pages में shared-header/app/editor script cache version update, ताकि browser पुराना cached JavaScript न चलाए.
- `RK_BlogSphere_Article_Studio_Setup.sql`
- `RK_BlogSphere_Article_Studio_Cron_Setup.sql`

## Update करने का क्रम

1. GitHub repository का backup रखें.
2. Supabase Dashboard → SQL Editor में `RK_BlogSphere_Article_Studio_Setup.sql` की पूरी सामग्री चलाएँ. यह existing database पर additive migration है; posts content/data delete नहीं करता.
3. Updated Files ZIP extract करें. उसमें मौजूद files को अपने GitHub project के समान paths/root में replace करें. Folder paths न बदलें.
4. GitHub में Commit Changes करें और Netlify deployment पूरा होने दें.
5. Site को hard refresh करें या private/incognito tab में खोलें.

## Scheduled publishing चालू करना जरूरी है

SQL migration `public.rk_publish_due_articles()` function बनाती है। Automatic scheduled publishing के लिए Supabase Cron (pg_cron) enable करना जरूरी है:

1. Supabase Dashboard → Integrations → Cron खोलें और `pg_cron` enable करें.
2. Cron Job बनाएँ:
   - Name: `rk-publish-due-articles`
   - Schedule: `* * * * *` (हर minute)
   - SQL command: `SELECT public.rk_publish_due_articles();`
3. वैकल्पिक रूप से, `RK_BlogSphere_Article_Studio_Cron_Setup.sql` को SQL Editor में चलाएँ.
4. Cron के Job History/Run History में successful runs देखें.

Supabase Cron jobs Dashboard ke Cron interface या SQL `cron.schedule()` से बनाए जा सकते हैं; उसी name से दूसरा job बनाने पर वह existing job को replace करता है. Official docs: https://supabase.com/docs/guides/cron and https://supabase.com/docs/guides/cron/quickstart.

## बहुत जरूरी media privacy note

`rk-article-studio-media` bucket public है, क्योंकि published articles के images, audio, video और PDF readers को public URL से दिखाने होते हैं. यहाँ केवल वही media upload करें जिसे article publish होने पर सार्वजनिक दिखाना स्वीकार्य है. निजी ID documents, account records या confidential files यहाँ upload न करें. Upload सीमा 50 MB प्रति file है.

Browser code में Supabase `service_role` / Secret key कभी न डालें. Frontend केवल existing publishable/anon key इस्तेमाल करता है.

## Test checklist

- Contributor/Author से Write Article खोलें, title/content भरें, Save Draft करें और auto-save verify करें.
- Media upload करके article preview में image/video/audio/PDF देखें.
- Content block, Table of Contents, animation और SEO preview test करें.
- Existing article बदलकर Save करें और Version History में पुराना version restore करें.
- Contributor/Author से Submit for Review करें; Editor/Admin moderation queue में approve/reject करें.
- Editor/Admin/Super Admin से Publish Now और future Schedule test करें.
- Super Admin global animation setting save करके public Reader में effect जाँचें.
- Reader में font controls, Dark Reading, Read Aloud, Share और Print test करें.

## जाँच की सीमा

JavaScript syntax, HTML parsing, IDs, local file references और ZIP integrity locally check किए गए हैं. Live Supabase RLS/Storage, Cron, Netlify deployment, mobile browser media playback और email/browser-specific behavior इस environment से test नहीं किए जा सके. यदि Supabase SQL migration या upload पर error आए तो पूरा error message साझा करें.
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
