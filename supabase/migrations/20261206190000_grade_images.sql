BEGIN;

alter table public.grades add column if not exists image_path text;

COMMIT;