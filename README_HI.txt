RK BLOGSPHERE - OLD ARTICLES VISIBILITY + AUTOMATIC USER ID CARD

Included changed files:
1. phase2-articles.html
2. phase2-reader.js
3. phase4-account.html
4. phase4-account.js
5. phase4-account.css
6. RK_BlogSphere_Old_Articles_Visibility_Fix.sql

OLD ARTICLES:
- Articles page and related-article query now use case-insensitive published matching.
- Article page script has a versioned URL so browsers fetch the updated reader script.
- SQL migration normalizes only rows whose status already means "published" (case/outer spaces).
- SQL rebuilds the SELECT policy for public published rows, each author's own posts, and editor/admin/super_admin moderation access.
- Draft, pending, rejected, or other status rows are NOT promoted automatically.
- The SQL prints the remaining status counts so other legacy status names can be checked safely.

AUTOMATIC USER ID CARD:
- My Account > My RK BlogSphere ID Card.
- Generates automatically for the signed-in user.
- Uses the user's profile name, username, role, join date and a stable short member number derived from their Supabase user ID.
- Fetches site_name and site_logo_url from public.site_settings so the Super Admin's current website branding is used.
- Does not print the user's email address or phone number on the shareable card.
- Download as JPEG, Download as PDF, Share JPEG, and Share PDF (where browser/device sharing supports file shares).
- PDF uses jsPDF CDN; if unavailable, browser Print > Save as PDF fallback is used.
- Keeps the existing My Account password-change feature.

INSTALLATION:
1. Backup your current site.
2. Replace these five website files in the site root:
   phase2-articles.html
   phase2-reader.js
   phase4-account.html
   phase4-account.js
   phase4-account.css
3. In Supabase SQL Editor, run RK_BlogSphere_Old_Articles_Visibility_Fix.sql once.
4. Deploy the complete website folder to Netlify.
5. Login and open My Account to see the automatically generated ID card.

NOTES:
- No table/schema change is required for the ID card.
- The card gets the site name/logo from site_settings. If that table does not allow signed-in SELECT, the card uses RK BlogSphere fallback branding.
- External logo/avatar images must allow CORS for being embedded in the exported JPEG/PDF. If not, the card uses text/initial fallbacks.
- Live Netlify/Supabase testing has not been performed in this package.
