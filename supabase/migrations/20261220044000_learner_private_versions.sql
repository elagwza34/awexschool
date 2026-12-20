begin;
set local lock_timeout='4s';
create table liveschool_internal.learner_details(
 request uuid primary key references liveschool_internal.learner_changes(request),
 official text not null check(length(official) between 3 and 120),birth date not null,
 track text not null check(track in ('arabic','languages')),photo text,
 email text,phone text,verified_at timestamptz,
 check(photo is null or (length(photo)<=65536 and photo ~ '^iVBORw0KGgo[A-Za-z0-9+/]+=*$')),
 check(email is null or length(email)<=254 and email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'),
 check(phone is null or phone ~ '^[+][1-9][0-9]{7,14}$'));
alter table liveschool_internal.learner_details enable row level security;
revoke all on liveschool_internal.learner_details from public,anon,authenticated;
create function public.request_student_details(p_grade text,p_year int,p_name text,p_reason text,p_token uuid,
 p_official text,p_birth date,p_track text,p_photo text,p_email text,p_phone text)
returns boolean language plpgsql security definer set search_path='' as $$
declare req uuid; previous liveschool_internal.learner_details;
begin
 if p_birth is null or p_birth>=current_date or not isfinite(p_birth) or p_birth<date '1900-01-01'
 or not coalesce(liveschool_internal.messaging_active(auth.uid(),array['student']),false) then return false;end if;
 if not coalesce(public.request_student_record(p_grade,p_year,p_name,p_reason,p_token),false) then return false;end if;
 select id into strict req from liveschool_internal.operational_requests where actor=auth.uid() and token=p_token and kind='learner_record';
 select d.* into previous from liveschool_internal.learner_details d join liveschool_internal.learner_changes c using(request)
 where c.student=auth.uid() and c.applied_at is not null order by c.applied_at desc limit 1;
 insert into liveschool_internal.learner_details(request,official,birth,track,photo,email,phone)
 values(req,trim(p_official),p_birth,p_track,coalesce(p_photo,previous.photo),
 coalesce(nullif(lower(trim(p_email)),''),previous.email),coalesce(nullif(trim(p_phone),''),previous.phone));
 return true;
end $$;

create function public.learner_private_versions() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(q) order by q.submitted desc),'[]'::jsonb)
 from (
 select o.id,o.submitted,o.decision,c.applied_at,d.official,d.birth,d.track,d.photo,d.email,d.phone,d.verified_at,g.stage_id,g.name grade
 from liveschool_internal.learner_details d join liveschool_internal.learner_changes c using(request)
 join liveschool_internal.operational_requests o on o.id=c.request join public.grades g on g.id=c.grade
 where (c.student=auth.uid() and liveschool_internal.messaging_active(auth.uid(),array['student']))
 or (o.decision is null and liveschool_internal.messaging_active(auth.uid(),array['admin']) and auth.uid()<>c.student)
 ) q
$$;
create function public.confirm_learner_contacts(p_request uuid) returns boolean language plpgsql security definer set search_path='' as $$
declare d liveschool_internal.learner_details; principal jsonb;
begin
 if not coalesce(liveschool_internal.messaging_active(auth.uid(),array['student']),false) then return false;end if;
 select v.* into d from liveschool_internal.learner_details v join liveschool_internal.learner_changes c using(request)
 where c.student=auth.uid() and c.applied_at is not null order by c.applied_at desc limit 1 for update of v;
 if not found or p_request is distinct from d.request then return false;end if;
 select to_jsonb(u) into principal from auth.users u where id=auth.uid();
 if principal is null or (d.email is not null and (lower(principal->>'email') is distinct from d.email or principal->>'email_confirmed_at' is null))
 or (d.phone is not null and (ltrim(principal->>'phone','+') is distinct from ltrim(d.phone,'+') or principal->>'phone_confirmed_at' is null))
 then return false;end if;
 update liveschool_internal.learner_details set verified_at=coalesce(verified_at,clock_timestamp()) where request=p_request;
 return true;
end $$;

create function public.progress_cohort(p_ids uuid[],p_grade text,p_year int) returns boolean
language plpgsql security definer set search_path='' as $$
declare k uuid;
begin
 if not coalesce(liveschool_internal.messaging_active(auth.uid(),array['admin']),false)
 or coalesce(cardinality(p_ids),0) not between 1 and 100 or p_grade is null or p_year is null
 or (select count(distinct v) from unnest(p_ids)v)<>cardinality(p_ids)
 or (select count(distinct grade) from liveschool_internal.learner_changes where request=any(p_ids))<>1 then return false;end if;
 for k in select unnest(p_ids) order by 1 loop
   if not coalesce(public.progress_learner(k,p_grade,p_year),false) then raise exception 'cohort_changed';end if;
 end loop;
 return true;
end $$;
revoke all on function public.request_student_details(text,int,text,text,uuid,text,date,text,text,text,text),public.learner_private_versions(),public.confirm_learner_contacts(uuid),public.progress_cohort(uuid[],text,int) from public,anon;
grant execute on function public.request_student_details(text,int,text,text,uuid,text,date,text,text,text,text),public.learner_private_versions(),public.confirm_learner_contacts(uuid),public.progress_cohort(uuid[],text,int) to authenticated;
commit;
