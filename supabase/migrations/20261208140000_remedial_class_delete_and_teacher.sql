begin;

-- Allow teacher assignment during class creation/edit via remedial_save.
-- p_teacher is optional: when omitted the class is created without a teacher
-- and the teacher can be assigned later via remedial_assign.
create or replace function public.remedial_save(
  p_id uuid,
  p_name text,
  p_description text,
  p_objectives text,
  p_grade text,
  p_subject text,
  p_start date,
  p_end date,
  p_capacity integer,
  p_teacher uuid default null
) returns uuid language plpgsql security definer set search_path='' as $$
declare existing public.remedial_classes; result uuid;
begin
  if not liveschool_internal.remedial_allowed(case when p_id is null then 'create' else 'edit' end) then raise insufficient_privilege; end if;
  if p_id is null then
    if p_teacher is not null and not liveschool_internal.messaging_active(p_teacher,array['teacher']) then
      raise exception 'Invalid teacher' using errcode='22023';
    end if;
    if p_teacher is not null and not exists(select 1 from public.teacher_profiles t where t.user_id=p_teacher and t.subject_id=p_subject) then
      raise exception 'Teacher does not teach this subject' using errcode='22023';
    end if;
    insert into public.remedial_classes(name,description,objectives,grade_id,subject_id,teacher_id,starts_on,ends_on,capacity)
      values(btrim(p_name),p_description,p_objectives,p_grade,p_subject,p_teacher,p_start,p_end,p_capacity) returning id into result;
  else
    select * into existing from public.remedial_classes where id=p_id for update;
    if not found or existing.status <> 'draft' then raise exception 'Draft class required' using errcode='22023'; end if;
    if existing.teacher_id is not null and existing.subject_id is distinct from p_subject then
      raise exception 'Assigned subject cannot change' using errcode='22023';
    end if;
    if p_capacity < (select count(*) from public.remedial_memberships where class_id=p_id and removed_at is null) then
      raise exception 'Capacity below current membership' using errcode='22023';
    end if;
    if p_teacher is not null and not liveschool_internal.messaging_active(p_teacher,array['teacher']) then
      raise exception 'Invalid teacher' using errcode='22023';
    end if;
    if p_teacher is not null and not exists(select 1 from public.teacher_profiles t where t.user_id=p_teacher and t.subject_id=p_subject) then
      raise exception 'Teacher does not teach this subject' using errcode='22023';
    end if;
    update public.remedial_classes set name=btrim(p_name),description=p_description,objectives=p_objectives,
      grade_id=p_grade,subject_id=p_subject,teacher_id=p_teacher,starts_on=p_start,ends_on=p_end,capacity=p_capacity where id=p_id;
    result := p_id;
  end if;
  insert into public.remedial_activity(class_id,actor_id,event) values(result,auth.uid(),case when p_id is null then 'created' else 'edited' end);
  return result;
end;
$$;

-- Delete a draft remedial class and all its related records (memberships, sessions, activity).
-- Only draft classes can be deleted. Requires the edit capability.
create or replace function public.remedial_delete(p_class uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare c public.remedial_classes; result uuid;
begin
  if not liveschool_internal.remedial_allowed('edit') then raise insufficient_privilege; end if;
  select * into c from public.remedial_classes where id=p_class for update;
  if not found or c.status <> 'draft' then raise exception 'Draft class required' using errcode='22023'; end if;
  delete from public.remedial_memberships where class_id=p_class;
  delete from public.class_sessions where remedial_class_id=p_class;
  delete from public.remedial_activity where class_id=p_class;
  delete from public.remedial_classes where id=p_class returning id into result;
  return p_class;
end;
$$;

revoke all on function public.remedial_save(uuid,text,text,text,text,text,date,date,integer,uuid), public.remedial_delete(uuid) from public,anon,service_role;
grant execute on function public.remedial_save(uuid,text,text,text,text,text,date,date,integer,uuid), public.remedial_delete(uuid) to authenticated;

commit;