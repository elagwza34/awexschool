begin;
set local lock_timeout='3s';
-- A request is separate from access. Only guardian_links conveys existing family permissions.
create table liveschool_internal.family_requests(
 id uuid primary key default gen_random_uuid(), creator uuid not null,
 student uuid, guardian uuid, removing boolean not null default false,
 link_version text, opened timestamptz not null default clock_timestamp(),
 paired timestamptz, closed timestamptz, decision boolean, reviewer uuid, evidence text,
 check(creator=student or creator=guardian),check(student<>guardian),
 check(removing=(link_version is not null))
);
create unique index one_family_invite on liveschool_internal.family_requests(creator)
 where closed is null and paired is null;
create unique index one_family_review on liveschool_internal.family_requests(student,guardian)
 where closed is null and paired is not null;
alter table liveschool_internal.family_requests enable row level security;
revoke all on liveschool_internal.family_requests from public,anon,authenticated,service_role;

create function public.request_family_link(p_action text,p_id uuid) returns uuid
 language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); k uuid; student_role boolean; parent_role boolean;
 a uuid; b uuid; v text; r liveschool_internal.family_requests;
begin
 student_role:=coalesce(liveschool_internal.messaging_active(u,array['student']),false);
 parent_role:=coalesce(liveschool_internal.messaging_active(u,array['parent']),false);
 if u is null or not (student_role or parent_role) then return null;end if;
 if p_action='cancel' then
   update liveschool_internal.family_requests set closed=clock_timestamp()
    where id=p_id and closed is null and u in(student,guardian) returning id into k;
   return k;
 end if;
 if p_action in ('student','parent') then
   if (p_action='student' and not student_role) or (p_action='parent' and not parent_role) then return null;end if;
   insert into liveschool_internal.family_requests(creator,student,guardian)
   values(u,case when p_action='student' then u end,case when p_action='parent' then u end)
   on conflict do nothing returning id into k;
   return k;
 end if;
 if p_action='join' then
   select * into r from liveschool_internal.family_requests
    where id=p_id and creator<>u and not removing and paired is null and closed is null for update;
   if not found then return null;end if;
   if r.student is null and student_role then a:=u;b:=r.guardian;
   elsif r.guardian is null and parent_role then a:=r.student;b:=u;
   else return null;end if;
   if not coalesce(liveschool_internal.messaging_active(a,array['student']) and
     liveschool_internal.messaging_active(b,array['parent']),false) then return null;end if;
   if exists(select from public.guardian_links where student_id=a and guardian_id=b) then return null; end if;
   update liveschool_internal.family_requests set student=a,guardian=b,paired=clock_timestamp()
    where id=r.id returning id into k;
   return k;
 end if;
 if p_action in ('remove_student','remove_parent') and u<>p_id then
   if p_action='remove_student' and parent_role then a:=p_id;b:=u;
   elsif p_action='remove_parent' and student_role then a:=u;b:=p_id;
   else return null;end if;
   select xmin::text into v from public.guardian_links where student_id=a and guardian_id=b for share;
   if not found then return null; end if;
   insert into liveschool_internal.family_requests(creator,student,guardian,removing,paired,link_version)
    values(u,a,b,true,clock_timestamp(),v) on conflict do nothing returning id into k;
   return k;
 end if;
 return null;
exception when unique_violation then return null;
end $$;

create function public.review_family_link(p_id uuid,p_approve boolean,p_evidence text,p_verified boolean) returns boolean
 language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); r liveschool_internal.family_requests;
begin
 if p_approve is null or (p_approve and p_verified is not true) or coalesce(length(trim(p_evidence)),0) not between 3 and 500
 or not coalesce(liveschool_internal.messaging_active(u,array['admin']),false) then return false;end if;
 select * into r from liveschool_internal.family_requests where id=p_id and closed is null
 and paired is not null and u not in(student,guardian) for update;
 if not found then return false;end if;
 if p_approve and r.removing then
   delete from public.guardian_links where student_id=r.student and guardian_id=r.guardian
     and xmin::text=r.link_version;
   if not found then return false;end if;
 elsif p_approve then
   perform 1 from public.profiles where user_id in (r.student,r.guardian) order by user_id for share;
   if not coalesce(liveschool_internal.messaging_active(r.student,array['student']) and
     liveschool_internal.messaging_active(r.guardian,array['parent']),false) then return false;end if;
   insert into public.guardian_links(guardian_id,student_id) values(r.guardian,r.student) on conflict do nothing;
   if not found then return false;end if;
 end if;
 update liveschool_internal.family_requests set closed=clock_timestamp(),decision=p_approve,
   reviewer=u,evidence=trim(p_evidence) where id=r.id;
 return true;
end $$;

create function public.family_requests() returns jsonb
 language sql stable security definer set search_path='' as $$
 with viewer as (
   select auth.uid() u,liveschool_internal.messaging_active(auth.uid(),array['admin']) staff,
    liveschool_internal.messaging_active(auth.uid(),array['student']) learner,
    liveschool_internal.messaging_active(auth.uid(),array['parent']) parent
 ), requests as (
   select r.id,r.removing,r.opened,r.paired,r.closed,r.decision,
    case when v.staff then r.student end student,case when v.staff then r.guardian end guardian,
    case when v.staff then to_jsonb(s)->>'display_name' end student_name,
    case when v.staff then to_jsonb(g)->>'display_name' end guardian_name
   from liveschool_internal.family_requests r cross join viewer v
   left join public.profiles s on s.user_id=r.student
   left join public.profiles g on g.user_id=r.guardian
   where case when v.staff then r.paired is not null and r.closed is null and v.u not in(r.student,r.guardian)
    else (v.learner and r.student=v.u) or (v.parent and r.guardian=v.u) end
   order by r.closed nulls first,r.opened desc
 ), links as (
   select p.user_id id,to_jsonb(p)->>'display_name' as name, l.student_id=v.u as as_student
    from public.guardian_links l cross join viewer v join public.profiles p
    on p.user_id=case when l.student_id=v.u then l.guardian_id else l.student_id end
    where not v.staff and ((v.learner and l.student_id=v.u) or (v.parent and l.guardian_id=v.u))
    and liveschool_internal.messaging_active(l.student_id,array['student'])
    and liveschool_internal.messaging_active(l.guardian_id,array['parent'])
 )
 select jsonb_build_object('requests',coalesce((select jsonb_agg(q) from requests q),'[]'::jsonb),
 'links',coalesce((select jsonb_agg(l) from links l),'[]'::jsonb))
$$;
revoke all on function public.family_requests(),public.request_family_link(text,uuid),public.review_family_link(uuid,boolean,text,boolean)
 from public,anon,authenticated,service_role;
grant execute on function public.family_requests(),public.request_family_link(text,uuid),public.review_family_link(uuid,boolean,text,boolean)
 to authenticated;
notify pgrst,'reload schema';
commit;
