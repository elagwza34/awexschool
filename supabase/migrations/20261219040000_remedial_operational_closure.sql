begin;
set local lock_timeout='4s';
create table academic.operational_closures(
 class_id uuid primary key references public.remedial_classes,
 reviewer uuid not null references public.profiles(user_id),
 reviewed_at timestamptz not null default clock_timestamp(),
 reason text not null check(length(trim(reason)) between 1 and 500)
);
alter table academic.operational_closures enable row level security;
revoke all on academic.operational_closures from public,anon,authenticated;
create trigger preserve_operational_closure before update or delete on academic.operational_closures
for each row execute function finance.immutable();

create function public.close_remedial_operations(p_class uuid,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not coalesce(liveschool_internal.messaging_active(auth.uid(),array['admin'])
 and liveschool_internal.remedial_allowed('edit'),false) then raise insufficient_privilege; end if;
 perform 1 from public.remedial_classes where id=p_class and status='active' and teacher_id<>auth.uid() for update;
 if not found or coalesce(length(trim(p_reason)),0) not between 1 and 500
 or not exists(select from public.class_sessions where remedial_class_id=p_class)
 or exists(select from public.class_sessions where remedial_class_id=p_class
 and (status not in ('completed','cancelled') or (status='completed' and ends_at>clock_timestamp()))) then return false; end if;
 insert into academic.operational_closures(class_id,reviewer,reason) values(p_class,auth.uid(),trim(p_reason)) on conflict do nothing;
 return found;
end $$;
revoke all on function public.close_remedial_operations(uuid,text) from public,anon;
grant execute on function public.close_remedial_operations(uuid,text) to authenticated;

create function academic.check_operational_closure() returns trigger language plpgsql security definer set search_path='' as $$
declare k uuid; previous uuid;
begin
 if tg_table_name='class_sessions' then
   if tg_op<>'DELETE' then k:=new.remedial_class_id; end if;
   if tg_op<>'INSERT' then previous:=old.remedial_class_id; end if;
 else
   if tg_op='UPDATE' and new.removed_at is not null then return new; end if;
   k:=new.class_id;
 end if;
 if k is not null or previous is not null then
   perform 1 from public.remedial_classes where id in (k,previous) order by id for update;
   if exists(select from academic.operational_closures where class_id in (k,previous))
   then raise exception 'remedial_operations_closed';end if;
 end if;
 if tg_op='DELETE' then return old;end if;
 return new;
end $$;
revoke all on function academic.check_operational_closure() from public,anon,authenticated;
create trigger enforce_operational_window before insert or delete or update of starts_at,ends_at,status,remedial_class_id,teacher_id
on public.class_sessions for each row execute function academic.check_operational_closure();
create trigger enforce_operational_membership before insert or update of removed_at,class_id,student_id
on public.remedial_memberships for each row execute function academic.check_operational_closure();

create or replace function public.remedial_evaluations(p_view text,p_student uuid default null) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(q) order by q.title,q.name),'[]'::jsonb) from (
 select c.id,c.name title,c.status class_state,(select reviewed_at from academic.operational_closures where class_id=c.id) operational_end,m.student_id student,p.display_name name,
 case when p_view<>'family' then (select jsonb_agg(jsonb_build_object('version',v.id,'phase',x.phase,'state',v.state,'title',v.instructions,'rubric',(select rubric from academic.pair_plans where class_id=c.id))
 order by x.phase desc) from academic.exams x join academic.versions v on v.exam=x.id where x.remedial=c.id) end versions,
 to_jsonb(i) initial,to_jsonb(f) final,
 case when i.maximum=f.maximum and i.maximum>0 and exists(select from academic.pair_plans plan where plan.class_id=c.id and plan.before_id=i.template and plan.after_id=f.template) and f.submitted>i.submitted
 and i.released is not null and f.released is not null then round((f.score-i.score)*100/i.maximum,2) end difference
 from public.remedial_classes c
 left join public.remedial_memberships m on m.class_id=c.id and m.removed_at is null
 left join public.profiles p on p.user_id=m.student_id
 left join lateral academic.checkpoint(c.id,m.student_id,'initial') i on true
 left join lateral academic.checkpoint(c.id,m.student_id,'final') f on true
 where c.status<>'cancelled' and case p_view
 when 'teacher' then auth.uid()=c.teacher_id and liveschool_internal.qualified(auth.uid(),c.grade_id,c.subject_id)
 when 'admin' then liveschool_internal.messaging_active(auth.uid(),array['admin']) and liveschool_internal.remedial_allowed('edit')
 when 'family' then p_student=m.student_id and liveschool_internal.family_scope(auth.uid(),p_student)
 else false end) q;
$$;
commit;
