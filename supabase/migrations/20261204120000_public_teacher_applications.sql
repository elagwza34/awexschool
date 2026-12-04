begin;

alter table public.teacher_intake_rate_limits
  drop constraint teacher_intake_rate_limits_subject_key_check,
  add constraint teacher_intake_rate_limits_subject_key_check check (
    subject_key in ('user', 'ip') or subject_key like 'user:%' or subject_key like 'ip:%'
    or subject_key ~ '^email:[a-f0-9]{64}$'
  );

-- The application server calls this only after verifying the teacher intake CAPTCHA.
-- Direct public Data API callers retain the existing application grants and RLS.
create function public.submit_public_teacher_application(
  p_email text,
  p_subject_id text,
  p_profile jsonb,
  p_ip_hash text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  contact_email text := lower(btrim(coalesce(p_email, '')));
  full_name_value text := btrim(coalesce(p_profile ->> 'fullName', ''));
  phone_value text := btrim(coalesce(p_profile ->> 'phone', ''));
  qualification_value text := btrim(coalesce(p_profile ->> 'qualification', ''));
  governorate_value text := btrim(coalesce(p_profile ->> 'governorate', ''));
  experience_value text := btrim(coalesce(p_profile ->> 'experience', ''));
  bio_value text := btrim(coalesce(p_profile ->> 'bio', ''));
  approach_value text := btrim(coalesce(p_profile ->> 'approach', ''));
  video_value text := btrim(coalesce(p_profile ->> 'video', ''));
  grade_ids text[];
  application_id uuid;
begin
  if char_length(contact_email) > 254
     or contact_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
     or coalesce(p_ip_hash, '') !~ '^[a-f0-9]{64}$'
     or jsonb_typeof(p_profile) is distinct from 'object'
     or jsonb_typeof(p_profile -> 'grades') is distinct from 'array'
     or char_length(full_name_value) not between 2 and 160
     or phone_value !~ '^\+?[0-9 ()-]{8,25}$'
     or char_length(regexp_replace(phone_value, '[^0-9]', '', 'g')) < 8
     or char_length(qualification_value) not between 2 and 160
     or char_length(governorate_value) not between 2 and 80
     or experience_value !~ '^[0-9]{1,2}$'
     or char_length(bio_value) not between 20 and 1500
     or char_length(approach_value) not between 10 and 1000
     or char_length(video_value) > 2048
     or (video_value <> '' and (video_value !~* '^https://[^/?#[:space:]]+' or video_value ~* '^https://[^/?#]*@')) then
    raise exception 'teacher_intake_invalid' using errcode = '23514';
  end if;
  if experience_value::integer > 70 or jsonb_array_length(p_profile -> 'grades') not between 1 and 20 then
    raise exception 'teacher_intake_invalid' using errcode = '23514';
  end if;

  select array_agg(distinct value) into grade_ids
  from jsonb_array_elements_text(p_profile -> 'grades') as requested(value);
  if not exists (select 1 from public.subjects where id = p_subject_id)
     or (select count(*) from public.grades where id = any(grade_ids)) <> cardinality(grade_ids) then
    raise exception 'teacher_intake_catalog_invalid' using errcode = '23514';
  end if;

  if not liveschool_internal.consume_teacher_intake_limit('submit', 'ip:' || p_ip_hash, 20, interval '24 hours') then
    return null;
  end if;
  if not liveschool_internal.consume_teacher_intake_limit(
    'submit', 'email:' || encode(sha256(convert_to(contact_email, 'UTF8')), 'hex'), 5, interval '24 hours'
  ) then
    return null;
  end if;

  insert into public.teacher_applications (email, full_name, subject_id, details, status)
  values (contact_email, full_name_value, p_subject_id, jsonb_build_object(
    'phone', phone_value, 'qualification', qualification_value,
    'governorate', governorate_value, 'experience', experience_value::integer,
    'bio', bio_value, 'approach', approach_value, 'grades', to_jsonb(grade_ids), 'video', video_value
  ), 'pending')
  on conflict (lower(email), subject_id) where status = 'pending' do nothing
  returning id into application_id;
  return application_id;
end;
$function$;

revoke all on function public.submit_public_teacher_application(text, text, jsonb, text)
  from public, anon, authenticated;
grant execute on function public.submit_public_teacher_application(text, text, jsonb, text) to service_role;

commit;
