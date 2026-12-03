RK BlogSphere - Header/Footer + Super Admin Gallery Link Fix

Replace these files in your existing website root:
- common-header.js
- common-header.css
- phase5-admin.html
- gallery.html

Then deploy the complete website folder to Netlify (not just this ZIP as a standalone site).

Changes:
- Shared header is retained across pages that load common-header.js.
- A consistent shared footer is inserted on pages using common-header.js.
- Gallery link is added to the role-filtered main navigation for Super Admin.
- Gallery Management link is restored in the Super Admin Control Center sidebar.
- Gallery page copy and file picker now advertise media formats; actual video/audio/PDF playback still depends on gallery.js and its current database/storage support.

No SQL is included. No database data is changed.
