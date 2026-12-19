begin;
alter table public.course_assignments add column allow_late boolean not null default false;
create function public.publish_group_homework(p_group uuid,p_title text,p_instructions text,p_due date,p_late boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare k uuid;
begin
 if p_due is null or p_due<(clock_timestamp() at time zone 'Africa/Cairo')::date or p_late is null or
 coalesce(length(trim(p_title)),0) not between 3 and 120 or coalesce(length(trim(p_instructions)),0) not between 1 and 5000 then return null; end if;
 k:=public.teacher_assignment_write('create',null,p_group,null,p_title,p_instructions,p_due,null);
 if k is not null and p_late then
 update public.course_assignments set allow_late=true where id=k and author_id=auth.uid() and group_id=p_group;
 if not found then raise exception 'scope_changed'; end if;
 end if;
 return k;
end $$;
create function liveschool_internal.check_submission_time() returns trigger language plpgsql security definer set search_path='' as $$
declare task public.course_assignments;
begin
 if tg_op='UPDATE' and (new.assignment_id<>old.assignment_id or new.student_id<>old.student_id)
 then raise exception 'submission_scope_changed' using errcode='42501'; end if;
 select * into strict task from public.course_assignments where id=new.assignment_id for share;
 if task.group_id is null then return new; end if;
 if tg_op='UPDATE' and new.response is not distinct from old.response then new.submitted_at:=old.submitted_at; return new; end if;
 new.submitted_at:=clock_timestamp();
 if task.archived_at is not null or (not task.allow_late and task.due_on<(new.submitted_at at time zone 'Africa/Cairo')::date)
 then raise exception 'assignment_closed' using errcode='42501'; end if;
 return new;
end $$;
create trigger guard_submission_time before insert or update of response,submitted_at,student_id,assignment_id
 on public.course_assignment_submissions for each row execute function liveschool_internal.check_submission_time();
revoke all on function liveschool_internal.check_submission_time(),public.publish_group_homework(uuid,text,text,date,boolean) from public,anon,authenticated;
grant execute on function public.publish_group_homework(uuid,text,text,date,boolean) to authenticated;
commit;
