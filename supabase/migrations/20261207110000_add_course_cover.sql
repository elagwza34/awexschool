alter table public.courses add column if not exists cover_path text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'courses_cover_path_check') then
    alter table public.courses
      add constraint courses_cover_path_check
      check (cover_path ~ '^/course-covers/[a-z0-9-]+\.(webp|png|jpg|jpeg)$');
  end if;
end $$;

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('course-covers', 'course-covers', true, 2097152, array['image/webp', 'image/png', 'image/jpeg'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Course covers public read" on storage.objects;
create policy "Course covers public read" on storage.objects
  for select to public
  using (bucket_id = 'course-covers');

drop policy if exists "Course covers admin insert" on storage.objects;
create policy "Course covers admin insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'course-covers');

drop policy if exists "Course covers admin update" on storage.objects;
create policy "Course covers admin update" on storage.objects
  for update to authenticated
  using (bucket_id = 'course-covers');

drop policy if exists "Course covers admin delete" on storage.objects;
create policy "Course covers admin delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'course-covers');
