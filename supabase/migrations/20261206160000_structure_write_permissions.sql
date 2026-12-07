-- Grant write access on educational structure tables to the server service role.
-- The admin structure actions run through ownerClient (service_role), which
-- bypasses RLS but still needs table privileges. Reads remain public.
-- Owner executes manually via Supabase SQL Editor. Historical migrations unchanged.
BEGIN;

grant select, insert, update, delete
  on public.stages, public.grades, public.subjects
  to service_role;

COMMIT;