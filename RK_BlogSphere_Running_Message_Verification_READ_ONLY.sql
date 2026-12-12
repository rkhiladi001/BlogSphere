-- RK BlogSphere Running Message diagnostic (READ ONLY)
-- Run in Supabase SQL Editor and share the result if the new message is still missing.

-- 1) Confirm the saved message list exists in the same settings table used by the Admin panel.
select key, value
from public.site_settings
where key = 'header_ticker_items';

-- 2) Confirm the public read function is installed.
select to_regprocedure('public.get_public_header_ticker()') as ticker_rpc;

-- 3) Confirm exactly what anonymous/public pages receive from the RPC.
select public.get_public_header_ticker() as public_running_messages;
