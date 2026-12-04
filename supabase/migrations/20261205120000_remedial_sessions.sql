begin;
set local lock_timeout = '5s';

alter table public.class_sessions
  add column remedial_class_id uuid references public.remedial_classes(id),
  alter column group_id drop not null,
  add constraint class_sessions_one_owner check (num_nonnulls(group_id,remedial_class_id)=1);
create index class_sessions_remedial_schedule on public.class_sessions(remedial_class_id,starts_at)
  where remedial_class_id is not null;

create or replace function liveschool_internal.validate_class_session()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  group_teacher uuid;
begin
  if new.remedial_class_id is not null then
    perform 1 from public.remedial_classes c
    where c.id=new.remedial_class_id and c.teacher_id=new.teacher_id
      and c.status in ('scheduled','active') for update;
    if not found then raise exception 'session_teacher_mismatch' using errcode='23514'; end if;
    return new;
  end if;

  select g.teacher_id into group_teacher
  from public.learning_groups g
  where g.id = new.group_id
  for update;
  if not found or group_teacher <> new.teacher_id then
    raise exception 'session_teacher_mismatch' using errcode = '23514';
  end if;
  return new;
end;
$function$;
create or replace function liveschool_internal.capture_session_roster_on_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  group_active boolean;
begin
  if new.status <> 'scheduled' or new.starts_at <= clock_timestamp() then
    return new;
  end if;

  if new.remedial_class_id is not null then
    insert into public.session_roster_snapshots(session_id,source,captured_by)
      values(new.id,'live',(select auth.uid()));
    insert into public.session_roster_entries(session_id,student_id,display_name,enrolled_at)
      select new.id,p.user_id,p.display_name,m.joined_at
      from public.remedial_memberships m join public.profiles p on p.user_id=m.student_id
      where m.class_id=new.remedial_class_id and m.removed_at is null
        and liveschool_internal.messaging_active(p.user_id,array['student']);
    return new;
  end if;

  select g.active into group_active
  from public.learning_groups g
  where g.id = new.group_id
  for update;
  if not found or group_active is not true then
    raise exception 'session_group_unavailable' using errcode = '23514';
  end if;

  insert into public.session_roster_snapshots (session_id, source, captured_by)
  values (new.id, 'live', (select auth.uid()));

  insert into public.session_roster_entries (session_id, student_id, display_name, enrolled_at)
  select new.id, p.user_id, p.display_name, gm.enrolled_at
  from public.group_members gm
  join public.profiles p on p.user_id = gm.student_id
  join public.account_roles r on r.user_id = p.user_id
  where gm.group_id = new.group_id and p.status = 'active' and r.role_code = 'student';

  return new;
end;
$function$;

drop trigger if exists class_session_teacher_consistency on public.class_sessions;
create trigger class_session_teacher_consistency
before insert or update of group_id,remedial_class_id,teacher_id on public.class_sessions
for each row execute function liveschool_internal.validate_class_session();

create function public.manage_remedial_session(
  p_class uuid,p_session uuid,p_title text,p_starts_at timestamptz,p_duration integer,
  p_operation text,p_join_url text
) returns uuid language plpgsql security definer set search_path='' as $$
declare
  classroom public.remedial_classes;
  existing public.class_sessions;
  result uuid;
  finish_at timestamptz;
begin
  if not coalesce(liveschool_internal.remedial_allowed('schedule'),false) then raise insufficient_privilege; end if;
  lock table public.class_sessions in share row exclusive mode;
  select * into classroom from public.remedial_classes where id=p_class for update;
  if not found then raise exception 'remedial_class_unavailable' using errcode='23514'; end if;

  if p_session is not null then
    select * into existing from public.class_sessions
    where id=p_session and remedial_class_id=p_class for update;
    if not found or existing.status<>'scheduled' then
      raise exception 'session_history_locked' using errcode='23514';
    end if;
  end if;
  if p_operation='complete' and p_session is not null and existing.ends_at<=clock_timestamp() then
    update public.class_sessions set status='completed' where id=p_session;
    return p_session;
  end if;
  if p_session is not null and existing.starts_at<=clock_timestamp() then
    raise exception 'session_history_locked' using errcode='23514';
  end if;
  if p_operation='cancel' and p_session is not null then
    update public.class_sessions set status='cancelled' where id=p_session;
    return p_session;
  end if;

  if p_operation is distinct from 'save' or classroom.status not in ('scheduled','active')
    or not coalesce(liveschool_internal.messaging_active(classroom.teacher_id,array['teacher']),false)
    or (p_session is not null and existing.teacher_id is distinct from classroom.teacher_id)
    or p_title is null or char_length(btrim(p_title)) not between 2 and 160
    or p_starts_at is null or not isfinite(p_starts_at) or p_starts_at<=clock_timestamp()
    or p_duration is null or p_duration not between 15 and 480 then
    raise exception 'session_invalid' using errcode='23514';
  end if;

  finish_at:=p_starts_at+make_interval(mins=>p_duration);
  if (p_starts_at at time zone 'Africa/Cairo')::date<classroom.starts_on
    or ((finish_at-interval '1 microsecond') at time zone 'Africa/Cairo')::date>classroom.ends_on then
    raise exception 'session_outside_class_dates' using errcode='23514';
  end if;
  if exists(select 1 from public.class_sessions s where s.id is distinct from p_session
    and s.status<>'cancelled' and (s.teacher_id=classroom.teacher_id or s.remedial_class_id=p_class)
    and s.starts_at<finish_at and s.ends_at>p_starts_at) then
    raise exception 'session_conflict' using errcode='23514';
  end if;

  if p_session is null then
    insert into public.class_sessions(remedial_class_id,teacher_id,title,starts_at,ends_at)
    values(p_class,classroom.teacher_id,btrim(p_title),p_starts_at,finish_at) returning id into result;
    if not exists(select 1 from public.session_roster_snapshots where session_id=result) then
      raise exception 'session_roster_missing' using errcode='23514';
    end if;
  else
    update public.class_sessions set title=btrim(p_title),starts_at=p_starts_at,ends_at=finish_at
      where id=p_session returning id into result;
  end if;
  if p_join_url is not null then
    insert into public.session_meetings(session_id,join_url) values(result,p_join_url)
      on conflict(session_id) do update set join_url=excluded.join_url;
  end if;
  return result;
end;
$$;

revoke all on function public.manage_remedial_session(uuid,uuid,text,timestamptz,integer,text,text)
  from public,anon,authenticated,service_role;
grant execute on function public.manage_remedial_session(uuid,uuid,text,timestamptz,integer,text,text) to authenticated;
create or replace function public.manage_class_session(
  p_session uuid, p_group uuid, p_teacher uuid, p_title text,
  p_starts_at timestamptz, p_duration integer, p_cancel boolean
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $session$
declare
  actor uuid := auth.uid();
  existing public.class_sessions%rowtype;
  assigned_teacher uuid;
  finish_at timestamptz;
  result_id uuid;
begin
  if not coalesce(liveschool_internal.has_active_role(actor, array['owner', 'admin']), false) then
    raise exception 'session_forbidden' using errcode = '42501';
  end if;

  lock table public.class_sessions in share row exclusive mode;

  if p_session is not null then
    select * into existing from public.class_sessions where id = p_session and remedial_class_id is null for update;
    if not found or existing.status <> 'scheduled' or existing.starts_at <= clock_timestamp() then
      raise exception 'session_history_locked' using errcode = '23514';
    end if;
    if p_cancel is true then
      update public.class_sessions set status = 'cancelled' where id = p_session;
      return p_session;
    end if;
    if p_group is distinct from existing.group_id or p_teacher is distinct from existing.teacher_id then
      raise exception 'session_roster_locked' using errcode = '23514';
    end if;
  elsif p_cancel is true then
    raise exception 'session_history_locked' using errcode = '23514';
  end if;

  if p_title is null or char_length(btrim(p_title)) not between 2 and 160
    or p_starts_at is null or not isfinite(p_starts_at) or p_starts_at <= clock_timestamp()
    or p_duration is null or p_duration not between 15 and 480 then
    raise exception 'session_invalid' using errcode = '23514';
  end if;

  select g.teacher_id into assigned_teacher
  from public.learning_groups g where g.id = p_group and g.active for update;
  if not found or assigned_teacher is distinct from p_teacher
    or not coalesce(liveschool_internal.has_active_role(assigned_teacher, array['teacher']), false) then
    raise exception 'session_teacher_group' using errcode = '23514';
  end if;

  finish_at := p_starts_at + make_interval(mins => p_duration);
  if exists (
    select 1 from public.class_sessions s
    where s.id is distinct from p_session and s.status <> 'cancelled'
      and (s.group_id = p_group or s.teacher_id = p_teacher)
      and s.starts_at < finish_at and s.ends_at > p_starts_at
  ) then
    raise exception 'session_conflict' using errcode = '23514';
  end if;

  if p_session is null then
    insert into public.class_sessions (group_id, teacher_id, title, starts_at, ends_at)
    values (p_group, p_teacher, btrim(p_title), p_starts_at, finish_at)
    returning id into result_id;
    if not exists (select 1 from public.session_roster_snapshots where session_id = result_id) then
      raise exception 'session_roster_missing' using errcode = '23514';
    end if;
  else
    update public.class_sessions
    set title = btrim(p_title), starts_at = p_starts_at, ends_at = finish_at
    where id = p_session returning id into result_id;
  end if;
  return result_id;
end;
$session$;
create or replace function public.class_session_join_url(p_session uuid)
returns text language sql stable security definer set search_path='' as $$
  select m.join_url from public.session_meetings m
    join public.class_sessions s on s.id=m.session_id
    left join public.learning_groups g on g.id=s.group_id and g.active and g.teacher_id=s.teacher_id
  where s.id=p_session and s.status='scheduled'
    and (g.id is not null or exists(select 1 from public.remedial_classes c
      where c.id=s.remedial_class_id and c.status='active' and c.teacher_id=s.teacher_id))
    and statement_timestamp() >= s.starts_at and statement_timestamp() < s.ends_at
    and ((s.teacher_id=auth.uid() and liveschool_internal.messaging_active(auth.uid(),array['teacher']))
      or (liveschool_internal.messaging_active(auth.uid(),array['student'])
        and (exists(select 1 from public.group_members gm where gm.group_id=g.id and gm.student_id=auth.uid())
          or exists(select 1 from public.remedial_memberships rm
            where rm.class_id=s.remedial_class_id and rm.student_id=auth.uid() and rm.removed_at is null))
        and exists(select 1 from public.session_roster_entries r where r.session_id=s.id and r.student_id=auth.uid())));
$$;

create function liveschool_internal.remedial_session_audience(p_session uuid,p_actor uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select exists (
    select 1 from public.class_sessions s join public.remedial_classes c on c.id=s.remedial_class_id
    where s.id=p_session and p_actor=(select auth.uid()) and (
      liveschool_internal.remedial_allowed('schedule')
      or liveschool_internal.remedial_allowed('view')
      or (c.status in ('scheduled','active','completed') and (
        (s.teacher_id=p_actor and c.teacher_id=p_actor
          and liveschool_internal.messaging_active(p_actor,array['teacher']))
        or exists(select 1 from public.session_roster_entries r
          join public.remedial_memberships m on m.class_id=c.id and m.student_id=r.student_id
          where r.session_id=s.id and m.removed_at is null
            and liveschool_internal.remedial_learner(r.student_id))
      ))
    )
  );
$$;
revoke all on function liveschool_internal.remedial_session_audience(uuid,uuid)
  from public,anon,authenticated,service_role;
grant execute on function liveschool_internal.remedial_session_audience(uuid,uuid) to authenticated;

create or replace function liveschool_internal.can_access_attendance_session(p_session_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.class_sessions s
    where s.id = p_session_id
      and (s.remedial_class_id is null or s.starts_at <= statement_timestamp()
        or liveschool_internal.remedial_session_audience(s.id,(select auth.uid())))
      and (
        (
          s.teacher_id = (select auth.uid())
          and liveschool_internal.has_active_role((select auth.uid()), array['teacher'])
        )
        or exists (
          select 1
          from public.session_roster_entries re
          where re.session_id = s.id
            and re.student_id = (select auth.uid())
            and liveschool_internal.has_active_role(re.student_id, array['student'])
        )
        or exists (
          select 1
          from public.session_roster_entries re
          join public.guardian_links gl on gl.student_id = re.student_id
          where re.session_id = s.id
            and gl.guardian_id = (select auth.uid())
            and liveschool_internal.has_active_role(gl.guardian_id, array['parent'])
            and liveschool_internal.has_active_role(re.student_id, array['student'])
        )
      )
  );
$function$;
create or replace function liveschool_internal.can_read_attendance_row(
  p_session_id uuid,
  p_student_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.class_sessions s
    where s.id = p_session_id
      and (s.remedial_class_id is null or s.starts_at <= statement_timestamp() or liveschool_internal.remedial_session_audience(s.id,(select auth.uid())))
      and (
        (
          s.teacher_id = (select auth.uid())
          and liveschool_internal.has_active_role((select auth.uid()), array['teacher'])
        )
        or exists (
          select 1
          from public.session_roster_entries re
          where re.session_id = s.id
            and re.student_id = p_student_id
            and re.student_id = (select auth.uid())
            and liveschool_internal.has_active_role(re.student_id, array['student'])
        )
        or exists (
          select 1
          from public.session_roster_entries re
          join public.guardian_links gl on gl.student_id = re.student_id
          where re.session_id = s.id
            and re.student_id = p_student_id
            and gl.guardian_id = (select auth.uid())
            and liveschool_internal.has_active_role(gl.guardian_id, array['parent'])
            and liveschool_internal.has_active_role(re.student_id, array['student'])
        )
      )
  );
$function$;

create policy "Remedial session audiences" on public.class_sessions for select to authenticated
  using (remedial_class_id is not null and liveschool_internal.remedial_session_audience(id,(select auth.uid())));

create or replace function public.record_session_attendance(
  p_session uuid,
  p_student uuid,
  p_status text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
<<record_session_attendance>>
declare
  actor_id uuid := (select auth.uid());
  actor_status text;
  session public.class_sessions%rowtype;
  attendance public.session_attendance%rowtype;
  marked_at timestamptz := clock_timestamp();
begin
  if p_session is null or p_student is null or p_status is null then
    return false;
  end if;
  if p_status not in ('present', 'absent', 'late') then
    return false;
  end if;
  if actor_id is null then
    raise exception 'attendance_forbidden' using errcode = '42501';
  end if;

  select p.status into actor_status
  from public.profiles p
  where p.user_id = actor_id
  for update;
  if not found or actor_status <> 'active' then
    raise exception 'attendance_forbidden' using errcode = '42501';
  end if;

  perform 1 from public.account_roles r where r.user_id = actor_id for update;
  if not exists (
    select 1 from public.account_roles r
    where r.user_id = actor_id and r.role_code = 'teacher'
  ) then
    raise exception 'attendance_forbidden' using errcode = '42501';
  end if;

  select s.* into session
  from public.class_sessions s
  where s.id = p_session
  for update;
  if not found
     or session.teacher_id <> actor_id
     or session.status = 'cancelled'
     or session.starts_at > marked_at then
    return false;
  end if;

  if session.remedial_class_id is not null and not exists (
    select 1 from public.remedial_classes c where c.id=session.remedial_class_id
      and c.teacher_id=actor_id and c.status in ('active','completed')
      and exists (
        select 1 from public.remedial_memberships m
        where m.class_id=c.id and m.student_id=p_student and m.joined_at<=session.starts_at
          and (m.removed_at is null or m.removed_at>session.starts_at)
      )
  ) then return false; end if;

  if not exists (
    select 1 from public.session_roster_snapshots rs where rs.session_id = p_session
  ) then
    return false;
  end if;

  perform 1
  from public.session_roster_entries re
  where re.session_id = p_session and re.student_id = p_student
  for update;
  if not found then
    return false;
  end if;

  select sa.* into attendance
  from public.session_attendance sa
  where sa.session_id = p_session and sa.student_id = p_student
  for update;

  if found and attendance.status = p_status then
    return true;
  end if;

  if found then
    update public.session_attendance sa
    set status = p_status,
        marked_at = record_session_attendance.marked_at,
        marked_by = actor_id
    where sa.session_id = p_session and sa.student_id = p_student;
  else
    insert into public.session_attendance (session_id, student_id, status, marked_at, marked_by)
    values (p_session, p_student, p_status, marked_at, actor_id);
  end if;

  insert into public.session_attendance_events (
    session_id, student_id, previous_status, new_status, marked_by, marked_at
  ) values (
    p_session, p_student, attendance.status, p_status, actor_id, marked_at
  );

  return true;
end;
$function$;

commit;
