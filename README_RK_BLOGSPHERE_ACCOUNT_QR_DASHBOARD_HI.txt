RK BLOGSPHERE – DASHBOARD, SINGLE SIGN-IN BUTTON, COLOURFUL UI & QR LOGIN
==========================================================================

WHAT THIS UPDATE CHANGES
------------------------
1. Dashboard now contains the rolePanel element used by app.js. Signed-in
   Reader, Contributor, Author, Editor, Admin and Super Admin accounts get
   their role-based workspace cards instead of an empty dashboard.
2. Dashboard access is available to every signed-in role. Write, gallery,
   analytics and Super Admin permissions remain role-restricted in the
   shared header's page access rules.
3. Header shows one guest button: “Sign In / Sign Up”. The separate buttons
   are removed. Sign-in and sign-up are separate tabs on auth.html.
4. Public header shows Content, About and FAQ. After sign-in, these public
   discovery links are hidden from role-panel headers. Footer links remain.
5. Colourful page backgrounds, cards, dashboard workspace and login card.
6. QR login is a real one-time device-pairing flow. It is not a static QR:
   desktop displays a short-lived code, phone scans it, account holder signs
   in on the phone (if needed) and taps Approve. Desktop receives a one-time
   Supabase magic-link token and completes sign-in.
7. The service-role key stays only in Supabase Edge Function secrets. Never
   paste it into config.js, auth.js, HTML or any public website file.

FILES IN THIS UPDATE
--------------------
Replace these files in your website root:
- app.js
- auth.html
- auth.css
- auth.js
- common-header.js
- common-header.css
- dashboard.html
- style.css
- qr-approve.html
- qr-approve.js

Also deploy the Supabase Edge Function source:
- supabase/functions/qr-auth/index.ts

Run the SQL migration:
- RK_BlogSphere_QR_Login_Setup.sql

Do NOT replace config.js. Your existing Supabase URL and publishable/anon key
must stay in config.js as they currently are.

INSTALLATION – WEBSITE
----------------------
1. Download and extract this ZIP.
2. Copy the files listed above into the website root folder, replacing files
   with the same names. Keep all other website files and images.
3. Keep the supplied supabase/functions/qr-auth/index.ts path for the
   Supabase Edge Function deployment step below.
4. Upload/deploy the complete website folder to Netlify.
5. The `supabase/` folder in this ZIP is Edge Function source only. Do NOT
   copy/publish that folder inside the public Netlify website root. Use it
   only for the Supabase CLI deployment or open its index.ts file and copy
   the source into the Supabase Dashboard function editor.

INSTALLATION – SUPABASE SQL
---------------------------
1. Open Supabase Dashboard → SQL Editor → New Query.
2. Open RK_BlogSphere_QR_Login_Setup.sql from this ZIP.
3. Copy the complete SQL into SQL Editor and press Run.
4. The migration creates a private qr_login_challenges table. Browser roles
   anon/authenticated do not receive direct table access. Edge Function's
   service_role performs the pairing operations.

INSTALLATION – SUPABASE EDGE FUNCTION
-------------------------------------
QR login will NOT work until this function is deployed. Email/password login
continues to work without it.

Option A – Supabase CLI (recommended):
1. Keep the folder structure: supabase/functions/qr-auth/index.ts.
2. From the project root run:
   supabase login
   supabase link --project-ref zyajlhvpccoftutarkot
   supabase functions deploy qr-auth --no-verify-jwt
3. Deploy with --no-verify-jwt because start/poll use short-lived random
   challenge tokens; the function itself validates the signed-in phone JWT
   before accepting an approval. The database table stays private.
4. In Supabase Edge Function Secrets, set:
   SITE_URL = https://rkblogsphere.netlify.app
5. Confirm the function environment has SUPABASE_URL and
   SUPABASE_SERVICE_ROLE_KEY. Supabase normally provides project keys to Edge
   Functions. If SUPABASE_SERVICE_ROLE_KEY is not present, add the service
   role/secret key ONLY in Edge Function Secrets. Do not add it to Netlify or
   config.js. Never send this key in chat or screenshots.

Option B – Supabase Dashboard function editor:
1. Open Edge Functions and create a function named qr-auth.
2. Paste the complete source from supabase/functions/qr-auth/index.ts.
3. Disable gateway JWT verification for this function (equivalent to CLI
   --no-verify-jwt). The code validates the signed-in phone token for approve.
4. Deploy the function.
5. In Edge Function Secrets set SITE_URL to the production URL above and
   ensure SUPABASE_SERVICE_ROLE_KEY is configured as a secret.

AUTH REDIRECT SETTINGS
----------------------
Supabase → Authentication → URL Configuration:
- Site URL: https://rkblogsphere.netlify.app
- Add this Redirect URL pattern:
  https://rkblogsphere.netlify.app/**

HOW TO USE QR LOGIN
-------------------
1. On the computer open RK BlogSphere → Sign In / Sign Up → QR Login.
2. Tap Generate Login QR.
3. On your phone open the camera and scan the QR code.
4. The link opens qr-approve.html. If needed, sign in to RK BlogSphere on
   that phone. You will return to the approval screen.
5. Check the account email and tap Approve This Login.
6. The desktop browser signs in automatically. QR expires after about
   2 minutes and can be used only once.

SECURITY / LIMITATIONS
---------------------
- QR approval must come from a phone session already signed into the user's
  RK BlogSphere account. The user must explicitly tap Approve.
- The QR challenge is random, expires after 120 seconds, and can be claimed
  only once. Server-side challenge rows are not readable by website users.
- The magic-link token is minted server-side using Supabase Admin API and
  only the one-time token hash is returned to the desktop browser after the
  phone approves.
- Do not allow unknown people to scan and approve your QR code.
- This is a WhatsApp-style browser pairing experience, not WhatsApp account
  linking and not an integration with WhatsApp.
- Test email/password login and QR pairing after deployment. No live Supabase
  Edge Function deployment can be performed from this ZIP alone.
