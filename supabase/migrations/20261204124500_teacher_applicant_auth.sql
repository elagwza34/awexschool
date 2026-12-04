begin;

create table liveschool_internal.teacher_applicant_signups (
  digest text primary key check (digest ~ '^[a-f0-9]{64}$'),
  email_hash text not null check (email_hash ~ '^[a-f0-9]{64}$'),
  expires_at timestamptz not null
);
create table liveschool_internal.teacher_applicant_accounts (
  user_id uuid primary key references public.profiles(user_id) on delete cascade
);
alter table liveschool_internal.teacher_applicant_signups enable row level security;
alter table liveschool_internal.teacher_applicant_accounts enable row level security;
revoke all on liveschool_internal.teacher_applicant_signups, liveschool_internal.teacher_applicant_accounts
  from public, anon, authenticated, service_role;

create function public.reserve_teacher_applicant_signup(p_email text, p_digest text)
returns boolean
language plpgsql security definer set search_path = ''
as $function$
declare
  email_value text := lower(btrim(coalesce(p_email, '')));
  email_hash_value text := encode(sha256(convert_to(email_value, 'UTF8')), 'hex');
begin
  if length(email_value) > 254 or email_value !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
     or coalesce(p_digest, '') !~ '^[a-f0-9]{64}$' then return false; end if;
  begin
    if not liveschool_internal.consume_teacher_intake_limit('submit', 'ip:teacher-applicant-signup-global-hour', 20, interval '1 hour')
       or not liveschool_internal.consume_teacher_intake_limit('submit', 'ip:teacher-applicant-signup-global-day', 80, interval '24 hours')
       then raise sqlstate 'PT001'; end if;
    if not liveschool_internal.consume_teacher_intake_limit('submit',
       'ip:teacher-applicant-signup-cooldown:' || email_hash_value, 1, interval '60 seconds')
       or not liveschool_internal.consume_teacher_intake_limit('submit',
       'ip:teacher-applicant-signup-daily:' || email_hash_value, 3, interval '24 hours')
       then raise sqlstate 'PT001'; end if;
  exception when sqlstate 'PT001' then return false;
  end;
  delete from liveschool_internal.teacher_applicant_signups where expires_at <= clock_timestamp();
  delete from public.teacher_intake_rate_limits where scope = 'submit'
    and subject_key like 'ip:teacher-applicant-signup-%' and window_started_at <= clock_timestamp() - interval '24 hours';
  insert into liveschool_internal.teacher_applicant_signups values
    (p_digest, email_hash_value, clock_timestamp() + interval '5 minutes');
  return true;
end;
$function$;
revoke all on function public.reserve_teacher_applicant_signup(text,text) from public, anon, authenticated;
grant execute on function public.reserve_teacher_applicant_signup(text,text) to service_role;

create or replace function liveschool_internal.create_account_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  assigned_role text;
  applicant boolean := coalesce(new.raw_user_meta_data ->> 'account_kind', '') = 'teacher_applicant'
    and not coalesce(new.raw_app_meta_data ->> 'liveschool_role' in ('student','parent','teacher','support','manager','admin'), false);
begin
  if applicant then
    if new.email is null or new.email_confirmed_at is not null then
      raise exception 'teacher_applicant_confirmation_required' using errcode = '42501';
    end if;
    delete from liveschool_internal.teacher_applicant_signups
    where digest = encode(sha256(convert_to(new.raw_user_meta_data ->> 'teacher_applicant_admission', 'UTF8')), 'hex')
      and email_hash = encode(sha256(convert_to(lower(btrim(new.email)), 'UTF8')), 'hex')
      and expires_at > clock_timestamp();
    if not found then raise exception 'teacher_applicant_signup_not_admitted' using errcode = '42501'; end if;
  end if;
  assigned_role := case
    when new.raw_app_meta_data ->> 'liveschool_role' in ('student', 'parent', 'teacher', 'support', 'manager', 'admin')
      then new.raw_app_meta_data ->> 'liveschool_role'
    when new.raw_user_meta_data ->> 'account_kind' = 'parent' then 'parent'
    else 'student'
  end;
  insert into public.profiles (user_id, display_name, status)
  values (new.id, coalesce(nullif(left(btrim(new.raw_user_meta_data ->> 'display_name'), 100), ''), 'مستخدم'), 'active');
  if applicant then
    insert into liveschool_internal.teacher_applicant_accounts values (new.id);
  else
    insert into public.account_roles (user_id, role_code) values (new.id, assigned_role);
  end if;
  return new;
end;
$function$;

create function liveschool_internal.is_verified_teacher_applicant(p_actor uuid)
returns boolean
language sql stable security definer set search_path = ''
as $function$
  select exists (
    select 1 from liveschool_internal.teacher_applicant_accounts a
    join public.profiles p on p.user_id = a.user_id
    join auth.users u on u.id = a.user_id
    where a.user_id = p_actor and p.status = 'active' and u.email_confirmed_at is not null
      and not exists (select 1 from public.account_roles r where r.user_id = a.user_id)
  );
$function$;
revoke all on function liveschool_internal.is_verified_teacher_applicant(uuid) from public, anon, authenticated, service_role;

create function public.is_current_teacher_applicant()
returns boolean
language sql stable security definer set search_path = ''
as $function$
  select liveschool_internal.is_verified_teacher_applicant((select auth.uid()));
$function$;
revoke all on function public.is_current_teacher_applicant() from public, anon, service_role;
grant execute on function public.is_current_teacher_applicant() to authenticated;

create function public.submit_verified_teacher_application(p_actor uuid, p_subject_id text, p_profile jsonb)
returns uuid
language plpgsql security definer set search_path = ''
as $function$
declare
  verified_email text;
  application_id uuid;
  linked_account boolean;
begin
  perform 1 from public.profiles where user_id = p_actor for update;
  if not found then return null; end if;
  linked_account := coalesce(liveschool_internal.has_active_role(p_actor, array['student','parent']), false);
  if not linked_account and not liveschool_internal.is_verified_teacher_applicant(p_actor) then return null; end if;
  select email into verified_email from auth.users where id = p_actor and email_confirmed_at is not null for share;
  if verified_email is null then return null; end if;
  if not liveschool_internal.consume_teacher_intake_limit('submit', 'user:' || p_actor::text, 5, interval '24 hours') then
    return null;
  end if;
  -- Fixed cohort keys keep the existing email and aggregate limits independent of request headers.
  application_id := public.submit_public_teacher_application(verified_email, p_subject_id, p_profile,
    encode(sha256(convert_to(case when linked_account then 'verified linked teacher applications'
      else 'verified teacher applicant submissions' end, 'UTF8')), 'hex'));
  if application_id is not null then
    if linked_account then
      update public.teacher_applications set requester_id = p_actor, email_verified_at = clock_timestamp()
      where id = application_id;
    else
      -- Existing tracking verifies the reference and email for unlinked applications.
      update public.teacher_applications set email_verified_at = clock_timestamp(),
        details = details || jsonb_build_object('verified_applicant', p_actor)
      where id = application_id;
    end if;
  end if;
  return application_id;
end;
$function$;
revoke all on function public.submit_verified_teacher_application(uuid,text,jsonb) from public, anon, authenticated;
grant execute on function public.submit_verified_teacher_application(uuid,text,jsonb) to service_role;

create function public.complete_verified_teacher_applicant(p_application uuid, p_email text, p_profile jsonb)
returns uuid
language plpgsql security definer set search_path = ''
as $function$
declare
  actor_id uuid := (select auth.uid());
  application public.teacher_applications%rowtype;
  target_id uuid;
  grade_ids text[];
begin
  if actor_id is null or not liveschool_internal.has_active_role(actor_id, array['admin','owner']) then
    raise exception 'teacher_forbidden' using errcode = '42501';
  end if;
  select * into application from public.teacher_applications where id = p_application for update;
  if not found or application.status <> 'accepted' or application.teacher_user_id is not null
     or application.email is distinct from p_email or application.email_verified_at is null
     or not (application.details ? 'verified_applicant') then return null; end if;
  target_id := (application.details ->> 'verified_applicant')::uuid;
  perform 1 from public.profiles where user_id = target_id for update;
  if not liveschool_internal.is_verified_teacher_applicant(target_id) then return null; end if;
  perform 1 from auth.users where id = target_id and lower(email) = application.email and email_confirmed_at is not null for share;
  if not found or jsonb_typeof(p_profile) is distinct from 'object'
     or jsonb_typeof(p_profile -> 'grades') is distinct from 'array'
     or not exists (select 1 from public.subjects where id = p_profile ->> 'subject')
     or coalesce(p_profile ->> 'experience', '') !~ '^[0-9]{1,2}$'
     or length(btrim(coalesce(p_profile ->> 'fullName',''))) not between 2 and 160
     or length(btrim(coalesce(p_profile ->> 'displayName',''))) not between 2 and 100
     or (coalesce(p_profile ->> 'portrait', '') <> '' and p_profile ->> 'portrait' !~ '^/teachers/[a-z0-9-]+\.webp$') then
    return null;
  end if;
  if (p_profile ->> 'experience')::integer > 70 or jsonb_array_length(p_profile -> 'grades') not between 1 and 20 then
    return null;
  end if;
  select array_agg(distinct item) into grade_ids from jsonb_array_elements_text(p_profile -> 'grades') as g(item);
  if (select count(*) from public.grades where id = any(grade_ids)) <> cardinality(grade_ids) then return null; end if;

  insert into public.teacher_profiles (
    user_id, subject_id, full_name, qualification, experience_years, bio, portrait_path, onboarding_details
  ) values (
    target_id, p_profile ->> 'subject', p_profile ->> 'fullName', p_profile ->> 'qualification',
    (p_profile ->> 'experience')::smallint, p_profile ->> 'bio', nullif(p_profile ->> 'portrait', ''),
    jsonb_build_object('phone', p_profile ->> 'phone', 'governorate', p_profile ->> 'governorate',
      'approach', p_profile ->> 'approach', 'grades', p_profile -> 'grades', 'video', p_profile ->> 'video')
  );
  insert into public.account_roles (user_id, role_code) values (target_id, 'teacher');
  update public.profiles set display_name = btrim(p_profile ->> 'displayName') where user_id = target_id;
  update public.teacher_applications set teacher_user_id = target_id where id = p_application;
  return target_id;
end;
$function$;
revoke all on function public.complete_verified_teacher_applicant(uuid,text,jsonb) from public, anon, service_role;
grant execute on function public.complete_verified_teacher_applicant(uuid,text,jsonb) to authenticated;

commit;
