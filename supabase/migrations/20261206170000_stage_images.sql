-- Stage images: add an image to each educational stage and allow admins to
-- upload a picture when creating/editing a stage. Owner executes manually via
-- Supabase SQL Editor. Historical migrations unchanged.
BEGIN;

alter table public.stages add column if not exists image_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('stage-images', 'stage-images', true, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "Admins upload stage images" on storage.objects;
create policy "Admins upload stage images"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'stage-images'
    and exists (
      select 1
      from public.account_roles ar
      join public.profiles p on p.user_id = ar.user_id
      where ar.user_id = auth.uid()
        and ar.role_code = 'admin'
        and p.status = 'active'
    )
  );

drop policy if exists "Admins update stage images" on storage.objects;
create policy "Admins update stage images"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'stage-images'
    and exists (
      select 1
      from public.account_roles ar
      join public.profiles p on p.user_id = ar.user_id
      where ar.user_id = auth.uid()
        and ar.role_code = 'admin'
        and p.status = 'active'
    )
  )
  with check (
    bucket_id = 'stage-images'
    and exists (
      select 1
      from public.account_roles ar
      join public.profiles p on p.user_id = ar.user_id
      where ar.user_id = auth.uid()
        and ar.role_code = 'admin'
        and p.status = 'active'
    )
  );

COMMIT;