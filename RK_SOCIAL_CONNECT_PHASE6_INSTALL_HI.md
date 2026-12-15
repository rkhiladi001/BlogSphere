# RK BlogSphere — Social Connect Phase 6: Admin & Security

## ZIP mein kya hai
- `social-admin.html`, `social-admin.css`, `social-admin.js`: alag Social Connect Admin & Safety Center.
- `social-connect.html` / `.js`: Social Admin navigation, user report aur block controls.
- `social-feed.html` / `.js`: Social Admin navigation, post report aur author block controls.
- `social-chat.html` / `.js`: Social Admin navigation aur apne block kiye user ko chat start/send karne se rokna.
- `social-notifications.html`: Social Admin navigation.
- `RK_BlogSphere_Social_Connect_Phase6_Admin_Security_Setup.sql`: user ke diye hue Phase 6 schema/policies ka additive migration.

## Install steps
1. ZIP extract karein aur included files ko apne Netlify/GitHub project ke root mein same filenames ke saath upload karein. Sirf ZIP mein di gayi files upload karein; baaki project files ko delete/replace na karein.
2. Supabase SQL Editor mein `RK_BlogSphere_Social_Connect_Phase6_Admin_Security_Setup.sql` ko ek baar run karein.
3. Social Connect Admin ko manually grant karna zaroori hai. Supabase Dashboard → Authentication → Users mein apne admin account ka UUID copy karein. SQL Editor mein neeche wali query mein UUID replace karke run karein:

```sql
insert into public.social_admins (user_id)
values ('PASTE-YOUR-AUTH-USER-UUID-HERE')
on conflict (user_id) do nothing;
```

4. Site par usi account se login karke `social-admin.html` open karein.

## Zaroori security note
- Admin page access `is_social_admin()` aur RLS se verify hota hai; sirf page URL jaanne se admin access nahi milta.
- Block feature abhi UI mein user ke apne block record ke basis par chat start/send rokta hai. Diye gaye Phase 6 SQL mein server-side chat/follow/feed block enforcement policies nahi hain; isliye ise complete platform-wide block enforcement na samjhein. Iske liye additional database policies/triggers aur testing chahiye.
- SQL migration mein `social_admins` table par public insert grant nahi hai. Admin grant sirf trusted Supabase SQL Editor se karein.
- Reports mein status/note update aur moderation activity log hota hai. Post/comment/group deletion permanent hai; delete karne se pehle confirmation aata hai.
- Existing BlogSphere Admin Panel, articles, gallery, login/signup aur anya tables ko modify nahi kiya gaya.
