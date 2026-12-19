begin;
set local lock_timeout='4s';
alter table public.session_attendance_events add column correction_reason text;
alter table public.session_attendance add column teacher_reviewed_at timestamptz;
create function public.teacher_session_marks(p_session uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_agg(jsonb_build_object('student',r.student_id,'name',r.display_name,'status',m.status,
 'reviewed',m.teacher_reviewed_at,'open',now()<s.ends_at+interval '24 hours') order by r.display_name,r.student_id)
 from public.class_sessions s join public.session_roster_entries r on r.session_id=s.id
 left join public.session_attendance m on m.session_id=s.id and m.student_id=r.student_id
 where s.id=p_session and s.teacher_id=auth.uid() and s.status='completed' and s.ends_at<=now()
 and liveschool_internal.has_active_role(auth.uid(),array['teacher'])
 and exists(select from public.session_roster_snapshots where session_id=s.id)
 and (exists(select from public.learning_groups g where g.id=s.group_id and g.teacher_id=auth.uid() and g.active)
 or exists(select from public.remedial_classes c where c.id=s.remedial_class_id and c.teacher_id=auth.uid() and c.status in ('active','completed')));
$$;
-- Keep the existing writer and its roster validation behind the reviewed operation.
revoke execute on function public.record_session_attendance(uuid,uuid,text) from public,anon,authenticated;
create function public.teacher_review_mark(p_session uuid,p_student uuid,p_status text,p_previous text,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare s public.class_sessions; m public.session_attendance; stamp timestamptz;
begin
 perform 1 from public.profiles where user_id=auth.uid() and status='active' for update;
 if not found or not coalesce(liveschool_internal.has_active_role(auth.uid(),array['teacher']),false)
   or p_status is null or p_status not in ('present','late','absent') then return false; end if;
 select * into s from public.class_sessions where id=p_session and teacher_id=auth.uid() and status='completed' and ends_at<=now() for update;
 if not found or public.teacher_session_marks(p_session) is null then return false; end if;
 select * into m from public.session_attendance where session_id=p_session and student_id=p_student for update;
 if m.status is distinct from p_previous then return false; end if;
 if m.teacher_reviewed_at is null and clock_timestamp()>=s.ends_at+interval '24 hours' then return false; end if;
 if m.status is not null and m.status<>p_status and (p_reason is null or length(trim(p_reason)) not between 1 and 500) then return false; end if;
 if public.record_session_attendance(p_session,p_student,p_status) is not true then return false; end if;
 update public.session_attendance set teacher_reviewed_at=clock_timestamp()
 where session_id=p_session and student_id=p_student returning marked_at into stamp;
 if m.status is not null and m.status<>p_status then
   update public.session_attendance_events set correction_reason=trim(p_reason)
   where session_id=p_session and student_id=p_student and marked_at=stamp and marked_by=auth.uid() and new_status=p_status;
   if not found then raise exception 'missing attendance audit'; end if;
 end if;
 return true;
end $$;

alter table finance.agreements add column requires_acceptance boolean not null default false;
create table finance.agreement_acceptances(
 agreement uuid primary key references finance.agreements(id),
 teacher uuid not null references public.profiles(user_id),
 accepted_at timestamptz not null default clock_timestamp()
);
alter table finance.agreement_acceptances enable row level security;
revoke all on finance.agreement_acceptances from public,anon,authenticated;
create trigger immutable_acceptance before update or delete on finance.agreement_acceptances
 for each row execute function finance.immutable();
alter table finance.agreements alter column requires_acceptance set default true;
alter table finance.agreements add constraint teacher_fixed_fee check(not requires_acceptance or mode='fixed');
create function public.teacher_fixed_agreements() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'title',c.title,'service',g.name,'fee',a.fixed_minor::text,
 'start',a.starts_at,'end',a.ends_at,'accepted',ack.accepted_at) order by a.starts_at desc),'[]'::jsonb)
 from finance.agreements a join public.courses c on c.id=a.course left join public.learning_groups g on g.id=a.group_id
 left join finance.agreement_acceptances ack on ack.agreement=a.id and ack.teacher=a.teacher
 where a.teacher=auth.uid() and a.requires_acceptance and liveschool_internal.has_active_role(auth.uid(),array['teacher']);
$$;
create function public.teacher_accept_agreement(p_id uuid) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not coalesce(liveschool_internal.has_active_role(auth.uid(),array['teacher']),false) then return false; end if;
 insert into finance.agreement_acceptances(agreement,teacher)
 select id,teacher from finance.agreements where id=p_id and teacher=auth.uid() and created_by<>auth.uid()
 and requires_acceptance and mode='fixed' and (ends_at is null or ends_at>clock_timestamp())
 on conflict do nothing;
 if not found then return false; end if;
 perform finance.log('agreement_accepted',p_id,null,to_jsonb(auth.uid()),'Teacher acceptance');
 return true;
end $$;
create function liveschool_internal.require_fixed_session() returns trigger language plpgsql security definer set search_path='' as $$
declare a finance.agreements; accepted timestamptz;
begin
 select * into strict a from finance.agreements where id=new.agreement for share;
 select accepted_at into accepted from finance.agreement_acceptances where agreement=a.id and teacher=a.teacher;
 if a.requires_acceptance and (accepted is null or new.session_id is null or new.teacher<>a.teacher or new.amount_minor<>a.fixed_minor
   or not exists(select from public.class_sessions s join public.learning_groups g on g.id=s.group_id
    where s.id=new.session_id and s.teacher_id=a.teacher and s.status='completed' and s.ends_at<=clock_timestamp()
    and g.course_id=a.course and (a.group_id is null or a.group_id=g.id) and s.starts_at>=greatest(accepted,a.starts_at)
    and (a.ends_at is null or s.starts_at<a.ends_at))) then raise exception 'agreement not effective' using errcode='23514'; end if;
 return new;
end $$;
revoke all on function liveschool_internal.require_fixed_session() from public,anon,authenticated;
create trigger enforce_fixed_session before insert on finance.earnings for each row execute function liveschool_internal.require_fixed_session();
revoke all on function public.teacher_session_marks(uuid),public.teacher_review_mark(uuid,uuid,text,text,text),public.teacher_fixed_agreements(),public.teacher_accept_agreement(uuid) from public,anon;
grant execute on function public.teacher_session_marks(uuid),public.teacher_review_mark(uuid,uuid,text,text,text),public.teacher_fixed_agreements(),public.teacher_accept_agreement(uuid) to authenticated;
commit;
