# RK BlogSphere — Login Page Header/Footer and Signed-in Navigation

## Changes

1. `login.html` now loads the same `common-header.css` and `common-header.js` used by the rest of the website. The shared header, role-aware navigation, running announcement bar, account controls and shared footer are rendered on the login/sign-up page.
2. The colourful sign-in/sign-up panel and existing Supabase authentication, forgot-password and return-to-page logic are preserved. The page-level duplicate announcement strip was removed so only the shared header announcement bar appears.
3. Once a Supabase account session is detected, the header navigation hides `About`, `FAQ` and `Contact`. Guest navigation still shows these links. Footer information links are unchanged.
4. The shared theme CSS had overridden the logo's white background. Its logo rule now preserves the white backplate and padding.

## Deployment

- Extract and deploy the complete ZIP to the Netlify site root, or replace files from the updated-files ZIP at their matching root paths.
- No Supabase SQL, Storage bucket, key, or database changes are required for this update.
- Clear browser cache / refresh after deploy.

## Main files

- `login.html`
- `common-header.js`
- `ios-origin.css`
- `common-header.css` (included for the shared shell)
- HTML cache references updated to load the new shared header CSS/JS version.
