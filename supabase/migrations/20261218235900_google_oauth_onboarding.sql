begin;
set local lock_timeout='4s';
create table liveschool_internal.google_registrations (
 user_id uuid primary key references public.profiles(user_id) on delete cascade,
 kind text check(kind in ('student','parent','teacher_applicant')),
 phone text, consent_at timestamptz, policy_version text
);
alter table liveschool_internal.google_registrations enable row level security;
revoke all on liveschool_internal.google_registrations from public,anon,authenticated,service_role;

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
  -- Auth supplies the provider. A Google sign-up has no role until one-time onboarding.
  if new.raw_app_meta_data->>'provider'='google' then
    insert into public.profiles(user_id,display_name,status) values(new.id,
      coalesce(nullif(left(btrim(new.raw_user_meta_data->>'full_name'),100),''),'مستخدم'),'active');
    insert into liveschool_internal.google_registrations(user_id) values(new.id);
    return new;
  end if;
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


create function public.google_account_state() returns text
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
 if not exists(select from auth.users u join auth.identities i on i.user_id=u.id
   join public.profiles p on p.user_id=u.id
   where u.id=actor and u.email_confirmed_at is not null and p.status='active'
   and i.provider='google' and i.identity_data->>'email_verified'='true'
   and lower(i.identity_data->>'email')=lower(u.email))
 or exists(select from public.account_roles where user_id=actor and role_code not in ('student','parent','teacher')) then return 'denied'; end if;
 if exists(select from public.account_roles where user_id=actor and role_code='teacher') then return 'teacher'; end if;
 if exists(select from public.account_roles where user_id=actor) then return 'existing'; end if;
 if liveschool_internal.is_verified_teacher_applicant(actor) then
  if exists(select from public.teacher_applications where email_verified_at is not null
    and (requester_id=actor or details->>'verified_applicant'=actor::text) and status in ('pending','accepted')) then return 'pending'; end if;
  if exists(select from public.teacher_applications where email_verified_at is not null
    and (requester_id=actor or details->>'verified_applicant'=actor::text) and status='rejected') then return 'rejected'; end if;
  return 'applicant';
 end if;
 if exists(select from liveschool_internal.google_registrations where user_id=actor and consent_at is null) then return 'incomplete'; end if;
 return 'denied';
end $$;

create function public.finish_google_registration(p_kind text,p_name text,p_phone text,p_consent boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
 if p_consent is not true or p_kind is null or p_kind not in ('student','parent','teacher_applicant')
 or p_name is null or length(trim(p_name)) not between 2 and 100 or p_name !~ '[^[:space:]]'
 or p_phone is null or length(p_phone)>25 or p_phone !~ '^[+]?[0-9]([[:space:]()-]*[0-9]){7,14}$'
 then return false; end if;
 perform 1 from public.profiles where user_id=actor and status='active' for update;
 if not found or public.google_account_state()<>'incomplete' then return false; end if;
 update liveschool_internal.google_registrations set kind=p_kind,phone=p_phone,consent_at=clock_timestamp(),policy_version='google-v1'
 where user_id=actor and consent_at is null;
 if not found then return false; end if;
 update public.profiles set display_name=trim(p_name) where user_id=actor;
 if p_kind='teacher_applicant' then
   insert into liveschool_internal.teacher_applicant_accounts(user_id) values(actor);
 else
   insert into public.account_roles(user_id,role_code) values(actor,p_kind);
 end if;
 return true;
end $$;
revoke all on function public.google_account_state(),public.finish_google_registration(text,text,text,boolean) from public,anon,service_role;
grant execute on function public.google_account_state(),public.finish_google_registration(text,text,text,boolean) to authenticated;

-- Install as the Custom Access Token hook before enabling Google. Covers direct Auth clients.
create function public.guard_google_staff_token(event jsonb) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if (event->>'authentication_method'='oauth' or event->'claims'->'amr' @> '[{"method":"oauth"}]'::jsonb)
 and exists(select from public.account_roles where user_id=(event->>'user_id')::uuid
   and role_code not in ('teacher','student','parent')) then
   return jsonb_build_object('error',jsonb_build_object('http_code',403,'message','Use staff authentication'));
 end if;
 return jsonb_build_object('claims',event->'claims');
end $$;
revoke all on function public.guard_google_staff_token(jsonb) from public,anon,authenticated,service_role;
grant execute on function public.guard_google_staff_token(jsonb) to supabase_auth_admin;
commit;
