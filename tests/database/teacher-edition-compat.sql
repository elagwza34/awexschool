alter table public.teacher_profiles add column if not exists onboarding_details jsonb not null default '{}';
alter table public.courses add column if not exists cover_path text;
