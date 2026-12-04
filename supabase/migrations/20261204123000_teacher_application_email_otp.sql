begin;

create table liveschool_internal.teacher_application_otp (
  id uuid primary key,
  email text not null,
  subject_id text not null references public.subjects(id) on delete cascade,
  profile jsonb not null,
  requester_id uuid references public.profiles(user_id) on delete cascade,
  digest text not null check (digest ~ '^[a-f0-9]{64}$'),
  expires_at timestamptz not null,
  code_expires_at timestamptz not null,
  sent_at timestamptz not null,
  sends smallint not null default 1 check (sends between 1 and 3),
  attempts smallint not null default 0 check (attempts between 0 and 5)
);
alter table liveschool_internal.teacher_application_otp enable row level security;
revoke all on liveschool_internal.teacher_application_otp from public, anon, authenticated, service_role;
create index teacher_application_otp_expiry_idx on liveschool_internal.teacher_application_otp (expires_at);

create function public.reserve_teacher_application_otp(
  p_challenge uuid,
  p_digest text,
  p_email text default null,
  p_subject_id text default null,
  p_profile jsonb default null,
  p_actor uuid default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $function$
declare
  draft liveschool_internal.teacher_application_otp%rowtype;
  contact_email text;
  now_at timestamptz;
  requested_grade_ids text[];
begin
  if p_challenge is null or coalesce(p_digest, '') !~ '^[a-f0-9]{64}$' then return null; end if;
  if p_email is null then
    select * into draft from liveschool_internal.teacher_application_otp where id = p_challenge for update;
    if not found then return null; end if;
    now_at := clock_timestamp();
    if draft.expires_at <= now_at or draft.sends >= 3 or draft.attempts >= 5
       or draft.sent_at > now_at - interval '60 seconds' or draft.digest = p_digest then return null; end if;
    contact_email := draft.email;
  else
    now_at := clock_timestamp();
    contact_email := lower(btrim(p_email));
    if length(contact_email) > 254 or contact_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
       or jsonb_typeof(p_profile) is distinct from 'object'
       or jsonb_typeof(p_profile -> 'grades') is distinct from 'array'
       or length(p_profile::text) > 8192
       or not exists (select 1 from public.subjects where id = p_subject_id) then return null; end if;
    if jsonb_array_length(p_profile -> 'grades') not between 1 and 20 then return null; end if;
    select array_agg(distinct item) into requested_grade_ids from jsonb_array_elements_text(p_profile -> 'grades') as g(item);
    if (select count(*) from public.grades where id = any(requested_grade_ids)) <> cardinality(requested_grade_ids) then return null; end if;
    if p_actor is not null and (
      not liveschool_internal.has_active_role(p_actor, array['student','parent'])
      or not exists (select 1 from auth.users where id = p_actor and lower(email) = contact_email and email_confirmed_at is not null)
    ) then return null; end if;
  end if;

  -- Existing keys use the ip: namespace. These counters never use a request IP.
  -- Denials roll back all reservations, including rows for a newly supplied email.
  begin
    if not liveschool_internal.consume_teacher_intake_limit('submit', 'ip:teacher-otp-global-hour', 20, interval '1 hour')
      or not liveschool_internal.consume_teacher_intake_limit('submit', 'ip:teacher-otp-global-day', 80, interval '24 hours')
      then raise sqlstate 'PT001'; end if;
    if not liveschool_internal.consume_teacher_intake_limit('submit',
      'ip:teacher-otp-email-cooldown:' || encode(sha256(convert_to(contact_email, 'UTF8')), 'hex'), 1, interval '60 seconds')
      or not liveschool_internal.consume_teacher_intake_limit('submit',
      'ip:teacher-otp-email-day:' || encode(sha256(convert_to(contact_email, 'UTF8')), 'hex'), 3, interval '24 hours')
      then raise sqlstate 'PT001'; end if;
  exception when sqlstate 'PT001' then
    return null;
  end;

  if p_email is null then
    update liveschool_internal.teacher_application_otp
      set digest = p_digest, sends = sends + 1, sent_at = now_at,
          code_expires_at = least(expires_at, now_at + interval '10 minutes')
      where id = p_challenge;
  else
    insert into liveschool_internal.teacher_application_otp
      (id, email, subject_id, profile, requester_id, digest, expires_at, code_expires_at, sent_at)
    values (p_challenge, contact_email, p_subject_id, p_profile, p_actor, p_digest,
      now_at + interval '20 minutes', now_at + interval '10 minutes', now_at);
  end if;
  return contact_email;
end;
$function$;

create function public.verify_teacher_application_otp(p_challenge uuid, p_digest text, p_actor uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $function$
declare
  draft liveschool_internal.teacher_application_otp%rowtype;
  application_id uuid;
  now_at timestamptz;
begin
  select * into draft from liveschool_internal.teacher_application_otp where id = p_challenge for update;
  if not found then return null; end if;
  now_at := clock_timestamp();
  if draft.expires_at <= now_at or draft.code_expires_at <= now_at or draft.attempts >= 5 then return null; end if;
  if draft.requester_id is not null and (
    p_actor is distinct from draft.requester_id
    or not liveschool_internal.has_active_role(draft.requester_id, array['student','parent'])
    or not exists (
      select 1 from auth.users where id = draft.requester_id and lower(email) = draft.email and email_confirmed_at is not null
    )
  ) then return null; end if;

  if draft.digest is distinct from p_digest then
    update liveschool_internal.teacher_application_otp set attempts = attempts + 1 where id = draft.id;
    return null;
  end if;

  delete from liveschool_internal.teacher_application_otp where id = draft.id;
  insert into public.teacher_applications (email, full_name, subject_id, details, status, requester_id, email_verified_at)
  values (draft.email, draft.profile ->> 'fullName', draft.subject_id, jsonb_build_object(
    'phone', draft.profile -> 'phone', 'qualification', draft.profile -> 'qualification',
    'governorate', draft.profile -> 'governorate', 'experience', draft.profile -> 'experience',
    'bio', draft.profile -> 'bio', 'approach', draft.profile -> 'approach',
    'grades', draft.profile -> 'grades', 'video', draft.profile -> 'video'
  ), 'pending', draft.requester_id, now_at)
  on conflict (lower(email), subject_id) where status = 'pending' do nothing
  returning id into application_id;
  return coalesce(application_id::text, 'duplicate');
end;
$function$;

revoke all on function public.reserve_teacher_application_otp(uuid,text,text,text,jsonb,uuid) from public, anon, authenticated;
revoke all on function public.verify_teacher_application_otp(uuid,text,uuid) from public, anon, authenticated;
grant execute on function public.reserve_teacher_application_otp(uuid,text,text,text,jsonb,uuid) to service_role;
grant execute on function public.verify_teacher_application_otp(uuid,text,uuid) to service_role;

select cron.schedule('liveschool-teacher-otp-expiry', '*/5 * * * *', $job$
  delete from liveschool_internal.teacher_application_otp where expires_at <= clock_timestamp();
  delete from public.teacher_intake_rate_limits
  where scope = 'submit' and subject_key like 'ip:teacher-otp-%'
    and window_started_at <= clock_timestamp() - interval '24 hours';
$job$);

commit;
