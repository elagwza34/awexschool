begin;
set local lock_timeout='3s';
create table public.teacher_intake_records (
  kind text not null check(kind in ('draft','application','identity','review','verified','destination')),
  reference uuid not null,
  actor uuid not null references auth.users(id),
  details jsonb not null check(jsonb_typeof(details)='object' and octet_length(details::text)<=65536),
  files jsonb not null default '{}' check(jsonb_typeof(files)='object' and octet_length(files::text)<=7340032),
  created_at timestamptz not null default now(),
  primary key(kind,reference),
  check(kind <> 'draft' or (reference=actor and files='{}'))
);
alter table public.teacher_intake_records enable row level security;
revoke all on public.teacher_intake_records from public,anon,authenticated,service_role;
grant select,insert,update(kind,reference,actor,details,created_at) on public.teacher_intake_records to service_role;

create table public.teacher_intake_access (
  id uuid primary key default gen_random_uuid(),
  reviewer uuid not null references auth.users(id),
  kind text not null,
  reference uuid not null,
  item text not null,
  accessed_at timestamptz not null default now(),
  foreign key(kind,reference) references public.teacher_intake_records(kind,reference)
);
alter table public.teacher_intake_access enable row level security;
revoke all on public.teacher_intake_access from public,anon,authenticated,service_role;
grant insert on public.teacher_intake_access to service_role;

-- Preserve the legacy intake gates, quotas, and one primary subject. Extra requests grant no rights.
create function public.submit_extended_teacher_application(p_actor uuid,p_subject_id text,p_profile jsonb,p_details jsonb,p_files jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare ref uuid; choice jsonb;
begin
  if jsonb_typeof(p_details->'additional') is distinct from 'array' then raise exception 'Invalid subjects'; end if;
  for choice in select value from jsonb_array_elements(p_details->'additional') loop
    if choice->>'subject'=p_subject_id or not exists(select from public.subjects where id=choice->>'subject')
      or jsonb_typeof(choice->'grades') is distinct from 'array'
      or jsonb_array_length(choice->'grades') not between 1 and 20
      or exists(select from jsonb_array_elements_text(choice->'grades') g(id) where not exists(select from public.grades where grades.id=g.id))
    then raise exception 'Invalid catalog selection'; end if;
  end loop;
  ref:=public.submit_verified_teacher_application(p_actor,p_subject_id,p_profile);
  if ref is not null then
    insert into public.teacher_intake_records(kind,reference,actor,details,files)
    values ('application',ref,p_actor,p_details,p_files);
    delete from public.teacher_intake_records where kind='draft' and reference=p_actor and actor=p_actor;
  end if;
  return ref;
end $$;
revoke all on function public.submit_extended_teacher_application(uuid,text,jsonb,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.submit_extended_teacher_application(uuid,text,jsonb,jsonb,jsonb) to service_role;
-- Activation of legacy applications is unchanged. A preliminary acceptance is not a teaching grant.
create function liveschool_internal.verify_extended_teacher_activation()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if exists(select from public.teacher_intake_records where reference=new.id and kind='application')
    and not exists(select from public.teacher_intake_records where reference=new.id and kind='verified')
  then raise exception 'Teacher identity review required' using errcode='42501'; end if;
  return new;
end $$;
revoke all on function liveschool_internal.verify_extended_teacher_activation() from public,anon,authenticated;
create trigger verify_extended_teacher_activation before update of teacher_user_id on public.teacher_applications
for each row when(old.teacher_user_id is null and new.teacher_user_id is not null)
execute function liveschool_internal.verify_extended_teacher_activation();
notify pgrst,'reload schema';
commit;
