-- Tools tab reminder email (Jim, 2026-12-01): once a day, ask the
-- tool-reminders edge function to email about tools whose calibration or
-- inspection runs out within a month (it sends at most one email a day and
-- reminds each tool once per expiry date; see the function).
--
-- The function URL and shared secret live in Supabase Vault
-- ('tool_reminders_url', 'tool_reminders_secret'), created with
-- vault.create_secret(...) straight against the database before this runs,
-- never as literal values here (the repo is public).
--
-- Dev has no Vault entries, so on dev nothing is scheduled: the dev database
-- holds real crew contacts and must never get scheduled jobs.

create extension if not exists pg_net with schema extensions;

create or replace function "Cores".check_tool_reminders() returns void
language plpgsql security definer set search_path = 'Cores', 'extensions', 'vault', 'pg_catalog' as $$
declare
  v_secret text;
  v_url text;
begin
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'tool_reminders_secret';
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'tool_reminders_url';
  if v_secret is null or v_url is null then return; end if;
  perform net.http_post(
    url := v_url,
    headers := jsonb_build_object('Content-Type', 'application/json'),
    body := jsonb_build_object('secret', v_secret)
  );
end;
$$;
revoke all on function "Cores".check_tool_reminders() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from vault.decrypted_secrets where name = 'tool_reminders_url') then
    perform cron.schedule(
      'tool-reminders-daily',
      '0 11 * * *', -- 11:00 UTC = 7 or 8 am Atlantic
      $cron$ select "Cores".check_tool_reminders(); $cron$
    );
  end if;
end $$;
