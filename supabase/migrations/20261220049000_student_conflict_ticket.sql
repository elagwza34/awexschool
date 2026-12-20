begin;
set local lock_timeout='3s';
-- An overlap is a support request only. It never edits attendance or bookings.
create table liveschool_internal.student_conflicts(
 ticket uuid primary key references public.support_requests(id),
 first_session uuid not null references public.class_sessions(id),
 second_session uuid not null references public.class_sessions(id),
 created_at timestamptz not null default clock_timestamp(),
 check(first_session<second_session)
);
alter table liveschool_internal.student_conflicts enable row level security;
revoke all on liveschool_internal.student_conflicts from public,anon,authenticated;
create function public.student_schedule_conflict(p_first uuid,p_second uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare ticket_id uuid; a public.class_sessions; b public.class_sessions; u uuid:=auth.uid();
begin
 if not coalesce(liveschool_internal.messaging_active(u,array['student']),false)
 or p_first is null or p_second is null or p_first=p_second then return null;end if;
 select * into a from public.class_sessions where id=least(p_first,p_second);
 select * into b from public.class_sessions where id=greatest(p_first,p_second);
 if a.id is null or b.id is null or a.status<>'scheduled' or b.status<>'scheduled'
 or least(a.ends_at,b.ends_at)<=greatest(a.starts_at,b.starts_at,clock_timestamp()) then return null;end if;
 if (select count(*) from public.class_sessions s where s.id in(a.id,b.id)
 and (exists(select from public.student_my_groups_v2() g where g.group_id=s.group_id and g.enrolled_at<=s.starts_at
      and finance.access_allowed(u,g.course_id,g.group_id))
 or (s.remedial_class_id is not null and finance.session_entitled(u,s.remedial_class_id,s.id)
 and exists(select from public.remedial_memberships r where r.student_id=u and r.class_id=s.remedial_class_id
 and r.removed_at is null and r.joined_at<=s.starts_at))))<>2 then return null;end if;
 perform 1 from public.class_sessions s where s.id in(a.id,b.id) order by s.id for share;
 if not exists(select from public.class_sessions s where s.id=a.id and to_jsonb(s)=to_jsonb(a))
 or not exists(select from public.class_sessions s where s.id=b.id and to_jsonb(s)=to_jsonb(b)) then return null;end if;
 ticket_id:=public.student_open_ticket(gen_random_uuid(),'تعارض موعد حصتين',
   format('طلب مراجعة تعارض الحصتين %s و%s. المواعيد بتوقيت القاهرة %s و%s',a.id,b.id,
    a.starts_at at time zone 'Africa/Cairo',b.starts_at at time zone 'Africa/Cairo'),'technical');
 if ticket_id is not null then
 insert into liveschool_internal.student_conflicts(ticket,first_session,second_session) values(ticket_id,a.id,b.id) on conflict(ticket) do nothing;
 end if;
 return ticket_id;
end $$;
revoke all on function public.student_schedule_conflict(uuid,uuid) from public,anon;
grant execute on function public.student_schedule_conflict(uuid,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
