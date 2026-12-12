-- Run only after enabling pg_cron in Supabase Integrations > Cron.
-- Creates/updates the minute worker that publishes approved scheduled articles.
select cron.schedule(
  'rk-publish-due-articles',
  '* * * * *',
  $$select public.rk_publish_due_articles();$$
);
