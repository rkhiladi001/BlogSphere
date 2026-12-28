# RK BlogSphere — Phase 1 Security Audit (Static Source Review)

## Scope
Reviewed the supplied ZIP source only. No live Netlify deployment, Supabase database, Auth settings, Storage policies, DNS/WAF configuration, or production traffic was accessed. No SQL was executed and no existing application source files were modified.

## Checks completed
- 143 ZIP entries inventoried.
- 24 HTML files parsed without parser errors.
- All JavaScript files passed `node --check`.
- Frontend configuration contains a Supabase project URL and a publishable/anon key. No service-role/secret key or private-key material was found in the scanned source files.
- `supabase/functions/rk-user-admin/index.ts` verifies the caller JWT, checks the caller's `profiles.role` for `super_admin`, rejects self role/status changes, validates supported roles, limits bulk status changes to 50 IDs, and writes audit events.
- Vault metadata table SQL enables RLS and includes owner + Super Admin restrictions, including a restrictive policy.
- Article reader has an allowlist-based HTML sanitizer and restricts iframe hosts to YouTube/Vimeo and the configured Supabase media bucket.

## Findings / work required

### P1 — Security response headers are absent from the supplied deploy source
No Netlify `_headers` or `netlify.toml` file was present. This means the source package does not configure browser security headers. A conservative `_headers` file has been added in this Phase 1 patch. It sets MIME sniffing protection, a strict referrer policy, same-origin framing, disables unused camera/microphone/geolocation permissions, enables HSTS, and restricts framing/object/base URI through CSP directives. Validate any third-party embedding requirements after deployment.

### P1 — Live Supabase RLS and Storage policy state is unverified
The ZIP contains several SQL setup files and migrations, but source SQL cannot prove the policies currently deployed in your Supabase project. Existing project policies may differ or overlap. Do not run all SQL files blindly. Next step is a read-only live policy/schema audit in Supabase SQL Editor.

### P2 — Article content rendering needs focused adversarial testing
The reader sanitizer strips event-handler attributes and non-allowlisted elements, but permits selected media and iframe elements. Test hostile HTML, unusual URL encodings, malformed attributes, and all permitted iframe/media cases before treating this as fully hardened. Avoid broadening the allowlist without review.

### P2 — Edge Function abuse controls are incomplete
`rk-user-admin` has role checks and a bulk cap, but the source does not implement an application-level request-size limit or per-actor rate limit. Add server-side throttling and request-size validation in a later hardening step. CORS `Access-Control-Allow-Origin: *` is not by itself an authorization bypass because the function still requires a valid Bearer token and Super Admin role, but it can be narrowed to the production origin.

### P2 — Security event coverage is partial
The user-management audit table records administrative actions, but the supplied source does not establish a complete security event pipeline for failed login attempts, suspicious API traffic, or WAF events. Client-side logging alone must not be treated as trusted evidence.

## Phase 1 patch
Added `_headers` only. Existing HTML, CSS, JavaScript, Supabase configuration, database schema, and user content were left unchanged. The header rules are conservative and do not attempt to impose a full restrictive `default-src` CSP because the current pages load inline and third-party resources that need a complete dependency inventory first.

## Deployment and verification
1. Keep a backup of the currently deployed site.
2. Deploy the updated ZIP contents to the Netlify site root, including `_headers`.
3. Confirm the response headers on the deployed homepage and login page using browser developer tools or an HTTP header checker.
4. Test login, logout, signup, article embeds, Gallery, Vault, downloads, and Supabase Edge Function calls.
5. Do not publish any service-role/secret key. Keep it only in Supabase Edge Function secrets.

## Important limitation
This is a static source audit, not a penetration test or confirmation that the production site is secure. The live Supabase RLS/Storage/Auth configuration and deployed response headers still need verification.
