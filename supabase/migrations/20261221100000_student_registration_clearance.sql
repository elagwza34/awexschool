begin;
set local lock_timeout='3s';
set local statement_timeout='25s';

-- A clearance records the identity review. It never grants access to the learner.
create table liveschool_internal.student_clearances(
 request uuid primary key references liveschool_internal.family_intake(request),
 reviewer uuid not null, evidence text not null check(length(btrim(evidence)) between 3 and 500),
 cleared_at timestamptz not null default clock_timestamp()
);
alter table liveschool_internal.student_clearances enable row level security;
revoke all on liveschool_internal.student_clearances from public,anon,authenticated,service_role;

create function public.clear_student_registration(p_id uuid,p_evidence text,p_verified boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare address text;
begin
 if p_verified is not true or coalesce(length(btrim(p_evidence)),0) not between 3 and 500
    or liveschool_internal.messaging_active(auth.uid(),array['admin']) is not true then return false; end if;
 select i.contact into address from liveschool_internal.family_intake i
 join liveschool_internal.family_requests r on r.id=i.request
 where r.id=p_id and i.new_student and r.closed is null and r.student is null
 and r.guardian<>auth.uid() and liveschool_internal.messaging_active(r.guardian,array['parent'])
 for update of r;
 if not found then return false; end if;
 perform pg_advisory_xact_lock(hashtextextended(address,193));
 if exists(select from liveschool_internal.student_clearances where request=p_id) then return true; end if;
 if exists(select from auth.users where lower(email)=address and deleted_at is null)
 or exists(select from liveschool_internal.student_clearances c
 join liveschool_internal.family_intake i on i.request=c.request
 join liveschool_internal.family_requests r on r.id=i.request where i.contact=address and r.closed is null)
 then return false; end if;
 insert into liveschool_internal.student_clearances(request,reviewer,evidence) values(p_id,auth.uid(),btrim(p_evidence));
 return true;
end $$;

create function public.cleared_family_requests() returns table(request uuid)
language sql stable security definer set search_path='' as $$
 select c.request from liveschool_internal.student_clearances c join liveschool_internal.family_requests r on r.id=c.request
 where r.closed is null and ((r.guardian=auth.uid() and liveschool_internal.messaging_active(auth.uid(),array['parent']))
 or (r.guardian<>auth.uid() and liveschool_internal.messaging_active(auth.uid(),array['admin'])))
$$;

-- Applies to the existing approval RPC as well as the email-based review.
create function liveschool_internal.check_student_clearance() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if exists(select from liveschool_internal.family_intake i where i.request=new.id and i.new_student)
 and not exists(select from liveschool_internal.student_clearances c
 join auth.users u on u.id=new.student
 where c.request=new.id and u.created_at>=c.cleared_at)
 then raise exception 'student registration not cleared'; end if;
 return new;
end $$;
create trigger check_student_clearance before update of student on liveschool_internal.family_requests
 for each row when (old.student is null and new.student is not null)
 execute function liveschool_internal.check_student_clearance();

-- Fail closed while synthetic sessions cannot be isolated from shared reporting.
create function liveschool_internal.block_qa_family_link() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if exists(select from auth.users u where u.id in (new.guardian_id,new.student_id)
   and u.raw_app_meta_data ? 'qa_run')
 then raise exception 'synthetic family links disabled'; end if;
 return new;
end $$;
create trigger block_qa_family_link before insert or update of guardian_id,student_id on public.guardian_links
 for each row execute function liveschool_internal.block_qa_family_link();

create function public.review_verified_intake(p_id uuid,p_evidence text,p_permissions text[])
returns boolean language plpgsql security definer set search_path='' as $$
declare learner uuid;
begin
 if liveschool_internal.messaging_active(auth.uid(),array['admin']) is not true then return false; end if;
 select u.id into strict learner from liveschool_internal.family_intake i
 join liveschool_internal.family_requests r on r.id=i.request
 join auth.users u on lower(u.email)=i.contact and u.deleted_at is null
 where i.request=p_id and r.closed is null and r.student is null and r.guardian<>auth.uid()
 for update of r;
 return public.review_scoped_family_link(p_id,learner,p_evidence,p_permissions);
exception when no_data_found or too_many_rows then return false;
end $$;
revoke all on function liveschool_internal.check_student_clearance(),liveschool_internal.block_qa_family_link(),
 public.clear_student_registration(uuid,text,boolean),public.cleared_family_requests(),public.review_verified_intake(uuid,text,text[])
 from public,anon,authenticated,service_role;
grant execute on function public.clear_student_registration(uuid,text,boolean),public.cleared_family_requests(),
 public.review_verified_intake(uuid,text,text[]) to authenticated;
notify pgrst,'reload schema';
commit;
