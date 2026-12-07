-- Subject images: allow an image for each educational subject (uploaded from
-- the admin dashboard). Reuses the public stage-images bucket. Owner executes
-- manually via Supabase SQL Editor. Historical migrations unchanged.
BEGIN;

alter table public.subjects add column if not exists image_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('stage-images', 'stage-images', true, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

COMMIT;