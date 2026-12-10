-- RK BlogSphere: secure public read for the running announcement bar.
-- Run once in Supabase SQL Editor as the project owner/postgres role.
-- This exposes ONLY header_ticker_items, not the full site_settings table.

create or replace function public.get_public_header_ticker()
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  stored_value jsonb;
begin
  execute 'select pg_catalog.to_jsonb(value) from public.site_settings where key = $1 limit 1'
    into stored_value
    using 'header_ticker_items';

  if stored_value is null then
    return '[]'::jsonb;
  end if;

  -- Supports both json/jsonb columns and older text columns containing JSON.
  if pg_catalog.jsonb_typeof(stored_value) = 'string' then
    begin
      stored_value := (stored_value #>> '{}')::jsonb;
    exception when others then
      return '[]'::jsonb;
    end;
  end if;

  if pg_catalog.jsonb_typeof(stored_value) <> 'array' then
    return '[]'::jsonb;
  end if;

  -- Return only safe message fields, never arbitrary extra properties.
  return coalesce(
    (
      select jsonb_agg(
        jsonb_build_object(
          'text', left(item->>'text', 160),
          'url', case
            when coalesce(item->>'url', '') ~ '^https?://' then left(item->>'url', 1000)
            else ''
          end
        )
        order by ordinality
      )
      from jsonb_array_elements(stored_value) with ordinality as x(item, ordinality)
      where jsonb_typeof(item) = 'object'
        and nullif(btrim(item->>'text'), '') is not null
    ),
    '[]'::jsonb
  );
end;
$$;

revoke all on function public.get_public_header_ticker() from public;
grant execute on function public.get_public_header_ticker() to anon, authenticated;
