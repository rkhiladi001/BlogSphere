# RK BlogSphere — Social Connect Phase 5: Notifications

## Included files
- `social-notifications.html`, `.css`, `.js`: new notifications page.
- `social-connect.html` and `social-chat.html`: only add a Notifications navigation link.

## Install
1. Extract this ZIP.
2. Upload the five included files to the root of your existing Netlify site/repository, keeping the same filenames.
3. Do not delete or replace any other project files.
4. The Phase 5 SQL migration must already have been run in the same Supabase project. This frontend expects `public.social_notifications` with the columns `id`, `recipient_id`, `actor_id`, `notification_type`, `reference_id`, `message`, `is_read`, and `created_at`.
5. Sign in and open `social-notifications.html`.

## Included behavior
- Lists the latest 100 notifications for the signed-in user.
- Shows unread count, supports marking one notification or all notifications as read.
- Refresh button and Supabase Realtime subscription (when the table is included in the Realtime publication).
- Private-message notifications open Private Chats; other notification types open Social Connect.

## Safety / scope
- This is an additive frontend update. Existing database tables and records are not changed by this ZIP.
- No SQL migration is included because the Phase 5 SQL was previously confirmed as successfully run.
- Group chat and social-feed destination pages are not included in this Phase 5 ZIP; their notifications are displayed and route to Social Connect until those frontend sections are installed.
