-- Cheap security fixes. Apply in the night-studio SQL editor. Not applied by this repo.
-- 1. Stop anonymous callers from locking the dashboard. The old night_login_gate had a
--    global cap of 20 failures an hour, and anon could pass any IP.
-- 2. Move the autopost timer off the query string. The key belongs in a header.

do $$
declare r record;
begin
  for r in
    select p.oid::regprocedure as sig
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'night' and p.proname in ('night_login_gate', 'night_login_failed')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', r.sig);
  end loop;
end $$;

-- Replace the two pg_cron jobs so the key is a header. Fill in the site origin first.
-- select cron.unschedule(jobid) from cron.job where jobname in ('hushfloor-autopost', 'hushfloor-engage');
-- select cron.schedule('hushfloor-autopost', '*/5 * * * *', $cron$
--   select net.http_get(
--     url := 'https://YOUR_DOMAIN/api/autopost',
--     headers := jsonb_build_object('x-autopost-key', (select night.night_secret_get('autopost_key')))
--   );
-- $cron$);
-- select cron.schedule('hushfloor-engage', '2-59/10 * * * *', $cron$
--   select net.http_get(
--     url := 'https://YOUR_DOMAIN/api/engage',
--     headers := jsonb_build_object('x-autopost-key', (select night.night_secret_get('autopost_key')))
--   );
-- $cron$);
