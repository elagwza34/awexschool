begin;

create table public.remedial_classes (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 3 and 120),
  description text not null check (char_length(description) <= 2000),
  objectives text not null check (char_length(objectives) <= 2000),
  grade_id text not null references public.grades(id),
  subject_id text not null references public.subjects(id),
  teacher_id uuid references public.teacher_profiles(user_id),
  starts_on date not null,
  ends_on date not null check (ends_on >= starts_on),
  capacity integer not null check (capacity between 1 and 500),
  status text not null default 'draft' check (status in ('draft','scheduled','active','completed','archived','cancelled')),
  created_at timestamptz not null default now()
);

create table public.remedial_memberships (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.remedial_classes(id),
  student_id uuid not null references public.profiles(user_id),
  joined_at timestamptz not null default now(),
  removed_at timestamptz
);
create unique index remedial_current_membership on public.remedial_memberships(class_id,student_id) where removed_at is null;
create index remedial_student_membership on public.remedial_memberships(student_id,class_id) where removed_at is null;
create index remedial_teacher_classes on public.remedial_classes(teacher_id,status);

create table public.remedial_permissions (
  user_id uuid not null references public.profiles(user_id),
  capability text not null check (capability in ('view','create','edit','assign','members','schedule','attendance','archive')),
  primary key(user_id,capability)
);

create table public.remedial_activity (
  id bigint generated always as identity primary key,
  class_id uuid not null references public.remedial_classes(id),
  actor_id uuid not null references public.profiles(user_id),
  event text not null,
  before_value text,
  after_value text,
  created_at timestamptz not null default now()
);
create index remedial_activity_class on public.remedial_activity(class_id,id desc);

alter table public.remedial_classes enable row level security;
alter table public.remedial_memberships enable row level security;
alter table public.remedial_permissions enable row level security;
alter table public.remedial_activity enable row level security;
revoke all on public.remedial_classes, public.remedial_memberships, public.remedial_permissions, public.remedial_activity from public, anon, authenticated, service_role;
grant select on public.remedial_classes, public.remedial_memberships, public.remedial_permissions, public.remedial_activity to authenticated;

create function liveschool_internal.remedial_allowed(p_capability text)
returns boolean language sql stable security definer set search_path='' as $$
  select liveschool_internal.messaging_active(auth.uid(),array['owner'])
    or (liveschool_internal.messaging_active(auth.uid(),array['admin','manager','customer_service','support'])
      and exists (select 1 from public.remedial_permissions d where d.user_id=auth.uid() and d.capability=p_capability));
$$;

create function liveschool_internal.remedial_learner(p_student uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select liveschool_internal.messaging_active(p_student,array['student']) and
    (auth.uid()=p_student or (liveschool_internal.messaging_active(auth.uid(),array['parent']) and exists(
      select 1 from public.guardian_links g where g.guardian_id=auth.uid() and g.student_id=p_student)));
$$;

create function liveschool_internal.remedial_read(p_class uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select liveschool_internal.remedial_allowed('view') or exists (
    select 1 from public.remedial_classes c where c.id=p_class and c.status in ('scheduled','active','completed')
      and ((c.teacher_id=auth.uid() and liveschool_internal.messaging_active(auth.uid(),array['teacher']))
        or exists (select 1 from public.remedial_memberships m where m.class_id=c.id and m.removed_at is null
          and liveschool_internal.remedial_learner(m.student_id))));
$$;

revoke all on function liveschool_internal.remedial_allowed(text), liveschool_internal.remedial_learner(uuid), liveschool_internal.remedial_read(uuid) from public;
grant execute on function liveschool_internal.remedial_allowed(text), liveschool_internal.remedial_learner(uuid), liveschool_internal.remedial_read(uuid) to authenticated;
create policy "Remedial class audiences" on public.remedial_classes for select to authenticated using (liveschool_internal.remedial_read(id));
create policy "Remedial membership audiences" on public.remedial_memberships for select to authenticated using (
  liveschool_internal.remedial_allowed('view') or (removed_at is null and liveschool_internal.remedial_learner(student_id)
    and liveschool_internal.remedial_read(class_id)));
create policy "Remedial permission visibility" on public.remedial_permissions for select to authenticated
  using ((user_id=auth.uid() and liveschool_internal.messaging_active(auth.uid(),array['admin','manager','customer_service','support']))
    or liveschool_internal.messaging_active(auth.uid(),array['owner']));
create policy "Remedial activity staff only" on public.remedial_activity for select to authenticated using (liveschool_internal.remedial_allowed('view'));

create function public.remedial_delegate(p_user uuid,p_capability text,p_granted boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
  if not liveschool_internal.messaging_active(auth.uid(),array['owner']) then raise insufficient_privilege; end if;
  if p_granted then
    if not liveschool_internal.messaging_active(p_user,array['admin','manager','customer_service','support']) then
      raise exception 'Invalid delegate' using errcode='22023';
    end if;
    insert into public.remedial_permissions values(p_user,p_capability) on conflict do nothing;
  else
    delete from public.remedial_permissions where user_id=p_user and capability=p_capability;
  end if;
end;
$$;

create function public.remedial_save(p_id uuid,p_name text,p_description text,p_objectives text,p_grade text,p_subject text,p_start date,p_end date,p_capacity integer)
returns uuid language plpgsql security definer set search_path='' as $$
declare existing public.remedial_classes; result uuid;
begin
  if not liveschool_internal.remedial_allowed(case when p_id is null then 'create' else 'edit' end) then raise insufficient_privilege; end if;
  if p_id is null then
    insert into public.remedial_classes(name,description,objectives,grade_id,subject_id,starts_on,ends_on,capacity)
      values(btrim(p_name),p_description,p_objectives,p_grade,p_subject,p_start,p_end,p_capacity) returning id into result;
  else
    select * into existing from public.remedial_classes where id=p_id for update;
    if not found or existing.status <> 'draft' then raise exception 'Draft class required' using errcode='22023'; end if;
    if existing.teacher_id is not null and existing.subject_id is distinct from p_subject then
      raise exception 'Assigned subject cannot change' using errcode='22023';
    end if;
    if p_capacity < (select count(*) from public.remedial_memberships where class_id=p_id and removed_at is null) then
      raise exception 'Capacity below current membership' using errcode='22023';
    end if;
    update public.remedial_classes set name=btrim(p_name),description=p_description,objectives=p_objectives,
      grade_id=p_grade,subject_id=p_subject,starts_on=p_start,ends_on=p_end,capacity=p_capacity where id=p_id;
    result := p_id;
  end if;
  insert into public.remedial_activity(class_id,actor_id,event) values(result,auth.uid(),case when p_id is null then 'created' else 'edited' end);
  return result;
end;
$$;

create function public.remedial_assign(p_class uuid,p_teacher uuid)
returns void language plpgsql security definer set search_path='' as $$
declare c public.remedial_classes;
begin
  if not liveschool_internal.remedial_allowed('assign') then raise insufficient_privilege; end if;
  select * into c from public.remedial_classes where id=p_class for update;
  if not found or c.status not in ('draft','scheduled','active') or not liveschool_internal.messaging_active(p_teacher,array['teacher'])
    or not exists(select 1 from public.teacher_profiles t where t.user_id=p_teacher and t.subject_id=c.subject_id) then
    raise exception 'Invalid teacher or class' using errcode='22023';
  end if;
  if c.teacher_id is not distinct from p_teacher then return; end if;
  update public.remedial_classes set teacher_id=p_teacher where id=p_class;
  insert into public.remedial_activity(class_id,actor_id,event,before_value,after_value)
    values(p_class,auth.uid(),'teacher',c.teacher_id::text,p_teacher::text);
end;
$$;

create function public.remedial_member(p_class uuid,p_student uuid,p_enrolled boolean)
returns void language plpgsql security definer set search_path='' as $$
declare c public.remedial_classes;
begin
  if not liveschool_internal.remedial_allowed('members') then raise insufficient_privilege; end if;
  select * into c from public.remedial_classes where id=p_class for update;
  if not found or c.status not in ('draft','scheduled','active') or p_enrolled is null then
    raise exception 'Class membership is closed' using errcode='22023';
  end if;
  if p_enrolled then
    if not liveschool_internal.messaging_active(p_student,array['student']) then raise exception 'Ineligible student' using errcode='22023'; end if;
    if exists(select 1 from public.remedial_memberships where class_id=p_class and student_id=p_student and removed_at is null) then return; end if;
    if c.capacity <= (select count(*) from public.remedial_memberships where class_id=p_class and removed_at is null) then
      raise exception 'Capacity reached' using errcode='22023';
    end if;
    insert into public.remedial_memberships(class_id,student_id) values(p_class,p_student);
  else
    update public.remedial_memberships set removed_at=now() where class_id=p_class and student_id=p_student and removed_at is null;
    if not found then return; end if;
  end if;
  insert into public.remedial_activity(class_id,actor_id,event,after_value)
    values(p_class,auth.uid(),case when p_enrolled then 'student_added' else 'student_removed' end,p_student::text);
end;
$$;

create function public.remedial_transition(p_class uuid,p_status text)
returns void language plpgsql security definer set search_path='' as $$
declare c public.remedial_classes;
begin
  if not liveschool_internal.remedial_allowed(case when p_status='archived' then 'archive' else 'edit' end) then raise insufficient_privilege; end if;
  select * into c from public.remedial_classes where id=p_class for update;
  if not found or not coalesce(case c.status
    when 'draft' then p_status in ('scheduled','cancelled')
    when 'scheduled' then p_status in ('active','cancelled')
    when 'active' then p_status in ('completed','cancelled')
    when 'completed' then p_status='archived'
    when 'cancelled' then p_status='archived'
    else false end,false)
    or (p_status in ('scheduled','active') and not liveschool_internal.messaging_active(c.teacher_id,array['teacher'])) then
    raise exception 'Invalid class transition' using errcode='22023';
  end if;
  update public.remedial_classes set status=p_status where id=p_class;
  insert into public.remedial_activity(class_id,actor_id,event,before_value,after_value) values(p_class,auth.uid(),'status',c.status,p_status);
end;
$$;

revoke all on function public.remedial_delegate(uuid,text,boolean), public.remedial_save(uuid,text,text,text,text,text,date,date,integer),
  public.remedial_assign(uuid,uuid), public.remedial_member(uuid,uuid,boolean), public.remedial_transition(uuid,text) from public,anon,service_role;
grant execute on function public.remedial_delegate(uuid,text,boolean), public.remedial_save(uuid,text,text,text,text,text,date,date,integer),
  public.remedial_assign(uuid,uuid), public.remedial_member(uuid,uuid,boolean), public.remedial_transition(uuid,text) to authenticated;

create function public.remedial_candidates(p_class uuid,p_role text,p_query text default '')
returns table(user_id uuid,display_name text) language sql stable security definer set search_path='' as $$
  select p.user_id,p.display_name from public.profiles p
    where p_role in ('teacher','student')
      and liveschool_internal.remedial_allowed('view')
      and liveschool_internal.remedial_allowed(case when p_role='teacher' then 'assign' else 'members' end)
      and liveschool_internal.messaging_active(p.user_id,array[p_role])
      and exists(select 1 from public.remedial_classes c where c.id=p_class and c.status in ('draft','scheduled','active')
        and (p_role='student' or exists(select 1 from public.teacher_profiles t where t.user_id=p.user_id and t.subject_id=c.subject_id)))
      and strpos(lower(p.display_name),lower(left(coalesce(p_query,''),80)))>0
    order by p.display_name,p.user_id limit 30;
$$;
revoke all on function public.remedial_candidates(uuid,text,text) from public,anon,service_role;
grant execute on function public.remedial_candidates(uuid,text,text) to authenticated;
commit;
