create extension if not exists pg_cron with schema pg_catalog;

select cron.schedule(
  'liveschool-session-reminders',
  '*/5 * * * *',
  'select liveschool_internal.notify_upcoming_sessions()'
);
