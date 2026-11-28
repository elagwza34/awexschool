alter table public.chat_threads alter column group_id drop not null;
alter table public.chat_threads
  add column kind text not null default 'group',
  add column course_id uuid references public.courses(id),
  add column requester_id uuid references public.profiles(user_id),
  add column counterpart_id uuid references public.profiles(user_id),
  add constraint messaging_thread_scope check (
    (kind = 'group' and group_id is not null and course_id is null and requester_id is null and counterpart_id is null)
    or (kind = 'academic' and group_id is null and course_id is not null and requester_id is not null
      and counterpart_id is not null and requester_id <> counterpart_id)
    or (kind = 'administration' and group_id is null and course_id is null and requester_id is not null
      and requester_id is distinct from counterpart_id)
  );
create unique index chat_academic_scope on public.chat_threads(course_id, requester_id, counterpart_id)
  where kind = 'academic';
create index chat_admin_queue on public.chat_threads(created_at, id) where kind = 'administration' and counterpart_id is null;
alter table public.chat_messages add column client_request_id uuid;
create unique index chat_message_request on public.chat_messages(thread_id, sender_id, client_request_id);
create index chat_message_history on public.chat_messages(thread_id, created_at desc, id desc);
create index chat_sender_rate on public.chat_messages(sender_id, created_at desc);
alter table public.chat_participants add column last_read_message uuid references public.chat_messages(id);

create function liveschool_internal.messaging_active(p_user uuid, p_roles text[] default null)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p join public.account_roles r on r.user_id = p.user_id
    join auth.users u on u.id=p.user_id
    where p.user_id = p_user and p.status = 'active' and u.email_confirmed_at is not null
      and (p_roles is null or r.role_code = any(p_roles))
  );
$$;

create function liveschool_internal.messaging_academic(p_user uuid, p_teacher uuid, p_course uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select liveschool_internal.messaging_active(p_teacher, array['teacher'])
    and exists (
      select 1 from public.courses c join public.course_enrollments e on e.course_id = c.id
      where c.id = p_course and c.status = 'published' and e.status = 'active'
        and (c.teacher_id = p_teacher or exists (
          select 1 from public.learning_groups g join public.group_members m on m.group_id=g.id
          where g.course_id=c.id and g.active and g.teacher_id=p_teacher and m.student_id=e.student_id
        ))
        and liveschool_internal.messaging_active(e.student_id, array['student'])
        and ((e.student_id = p_user and liveschool_internal.messaging_active(p_user, array['student']))
          or (liveschool_internal.messaging_active(p_user, array['parent']) and exists (
            select 1 from public.guardian_links g where g.student_id = e.student_id and g.guardian_id = p_user
          )))
    );
$$;

create function liveschool_internal.messaging_member(p_thread uuid, p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.chat_threads t
    where t.id = p_thread and case t.kind
      when 'academic' then p_user in (t.requester_id,t.counterpart_id)
        and liveschool_internal.messaging_academic(t.requester_id,t.counterpart_id,t.course_id)
      when 'group' then exists (
        select 1 from public.learning_groups g where g.id = t.group_id and g.active and (
          (g.teacher_id = p_user and liveschool_internal.messaging_active(p_user,array['teacher']))
          or (liveschool_internal.messaging_active(p_user,array['student']) and exists (
            select 1 from public.group_members m where m.group_id = g.id and m.student_id = p_user
          ))
        )
      )
      when 'administration' then liveschool_internal.messaging_active(t.requester_id,array['student','teacher','parent'])
        and (p_user = t.requester_id or (p_user = t.counterpart_id
          and liveschool_internal.messaging_active(p_user,array['owner','admin'])))
      else false end
  );
$$;

create function liveschool_internal.messaging_can_read(p_thread uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select liveschool_internal.messaging_member(p_thread,auth.uid());
$$;

revoke all on function liveschool_internal.messaging_active(uuid,text[]),
  liveschool_internal.messaging_academic(uuid,uuid,uuid),
  liveschool_internal.messaging_member(uuid,uuid),
  liveschool_internal.messaging_can_read(uuid) from public, anon, authenticated;
grant execute on function liveschool_internal.messaging_can_read(uuid) to authenticated;

alter policy "Read joined threads" on public.chat_threads using (liveschool_internal.messaging_can_read(id));
alter policy "Read messages in joined threads" on public.chat_messages using (liveschool_internal.messaging_can_read(thread_id));
alter policy "Read own thread memberships" on public.chat_participants using (
  user_id = (select auth.uid()) and liveschool_internal.messaging_can_read(thread_id)
);
revoke insert, update, delete on public.chat_messages from anon,authenticated;

create table public.in_app_notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(user_id) on delete cascade,
  event_type text not null,
  event_key text not null,
  source_id uuid,
  thread_id uuid references public.chat_threads(id),
  detail text,
  learner_id uuid references public.profiles(user_id),
  created_at timestamptz not null default clock_timestamp(),
  read_at timestamptz,
  unique (recipient_id,event_type,event_key)
);
create index notification_recipient_history on public.in_app_notifications(recipient_id,created_at desc,id desc);
create index notification_recipient_unread on public.in_app_notifications(recipient_id) where read_at is null;
alter table public.in_app_notifications enable row level security;
revoke all on public.in_app_notifications from public,anon,authenticated;
grant select on public.in_app_notifications to authenticated;

create function liveschool_internal.messaging_is_active()
returns boolean language sql stable security definer set search_path = '' as $$
  select liveschool_internal.messaging_active(auth.uid());
$$;
revoke all on function liveschool_internal.messaging_is_active() from public,anon,authenticated;
grant execute on function liveschool_internal.messaging_is_active() to authenticated;

create policy "Read own authorized notifications" on public.in_app_notifications for select to authenticated
using (recipient_id = (select auth.uid()) and (select liveschool_internal.messaging_is_active())
  and (thread_id is null or liveschool_internal.messaging_can_read(thread_id)));

create policy "Receive own LiveSchool refresh signals" on realtime.messages for select to authenticated
using (extension = 'broadcast' and topic = realtime.topic() and realtime.topic() = 'liveschool:inbox:' || (select auth.uid())::text
  and (select liveschool_internal.messaging_is_active()));

create function liveschool_internal.messaging_signal(p_user uuid)
returns void language sql security definer set search_path = '' as $$
  select realtime.send('{}'::jsonb,'refresh','liveschool:inbox:' || p_user::text,true);
$$;
revoke all on function liveschool_internal.messaging_signal(uuid) from public,anon,authenticated;

create function public.open_message_thread(p_kind text, p_scope uuid, p_counterpart uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  thread uuid;
  learner uuid;
  teacher uuid;
begin
  if not liveschool_internal.messaging_active(actor) then raise exception 'messaging_denied' using errcode = '42501'; end if;
  if p_kind = 'academic' then
    if liveschool_internal.messaging_academic(actor,p_counterpart,p_scope) then
      learner := actor; teacher := p_counterpart;
    elsif liveschool_internal.messaging_academic(p_counterpart,actor,p_scope) then
      learner := p_counterpart; teacher := actor;
    else
      raise exception 'messaging_denied' using errcode = '42501';
    end if;
    if learner = teacher then raise exception 'messaging_denied' using errcode = '42501'; end if;
    insert into public.chat_threads(kind,course_id,requester_id,counterpart_id)
      values ('academic',p_scope,learner,teacher)
      on conflict (course_id,requester_id,counterpart_id) where kind = 'academic' do nothing;
    select id into thread from public.chat_threads where kind='academic' and course_id=p_scope
      and requester_id=learner and counterpart_id=teacher;
  elsif p_kind = 'group' then
    if not exists (
      select 1 from public.learning_groups g where g.id=p_scope and g.active and (
        (g.teacher_id=actor and liveschool_internal.messaging_active(actor,array['teacher']))
        or (liveschool_internal.messaging_active(actor,array['student']) and exists (
          select 1 from public.group_members m where m.group_id=g.id and m.student_id=actor
        ))
      )
    ) then raise exception 'messaging_denied' using errcode = '42501'; end if;
    insert into public.chat_threads(group_id) values (p_scope) on conflict (group_id) do nothing;
    select id into thread from public.chat_threads where group_id=p_scope;
  elsif p_kind = 'administration' and p_scope is null and p_counterpart is null
    and liveschool_internal.messaging_active(actor,array['student','teacher','parent']) then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(actor::text || ':administration',0));
    select id into thread from public.chat_threads where kind='administration' and requester_id=actor
      and not liveschool_internal.messaging_active(counterpart_id,array['owner','admin'])
      order by created_at desc,id desc limit 1;
    if found then return thread; end if;
    if (select count(*) from public.chat_threads where kind='administration' and requester_id=actor
        and created_at > clock_timestamp()-interval '1 day') >= 3 then
      raise exception 'messaging_rate_limit' using errcode = 'P0001';
    end if;
    insert into public.chat_threads(kind,requester_id) values ('administration',actor) returning id into thread;
  else
    raise exception 'messaging_denied' using errcode = '42501';
  end if;
  if not liveschool_internal.messaging_member(thread,actor) then raise exception 'messaging_denied' using errcode = '42501'; end if;
  return thread;
end;
$$;

create function public.message_administration_queue()
returns table(id uuid, created_at timestamptz, status text)
language sql stable security definer set search_path = '' as $$
  select t.id,t.created_at,'unassigned'::text from public.chat_threads t
  where t.kind='administration' and not liveschool_internal.messaging_active(t.counterpart_id,array['owner','admin'])
    and liveschool_internal.messaging_active(auth.uid(),array['owner'])
    and liveschool_internal.messaging_active(t.requester_id,array['student','teacher','parent'])
  order by t.created_at,t.id limit 100;
$$;

create function public.assign_message_case(p_thread uuid,p_assignee uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not liveschool_internal.messaging_active(auth.uid(),array['owner'])
    or not liveschool_internal.messaging_active(p_assignee,array['owner','admin']) then
    raise exception 'messaging_denied' using errcode = '42501';
  end if;
  update public.chat_threads set counterpart_id=p_assignee
  where id=p_thread and kind='administration' and requester_id<>p_assignee
    and not liveschool_internal.messaging_active(counterpart_id,array['owner','admin'])
    and liveschool_internal.messaging_active(requester_id,array['student','teacher','parent']);
  if not found then return false; end if;
  perform liveschool_internal.messaging_signal(p_assignee);
  return true;
end;
$$;

create function public.send_message(p_thread uuid,p_request uuid,p_body text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  message_id uuid;
begin
  if actor is null or p_request is null or p_body is null or p_body !~ '[^[:space:]]' or octet_length(p_body)>8000 or char_length(btrim(p_body)) not between 1 and 2000 then
    raise exception 'messaging_invalid' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(actor::text || ':message',0));
  if not liveschool_internal.messaging_member(p_thread,actor) then raise exception 'messaging_denied' using errcode = '42501'; end if;
  select id into message_id from public.chat_messages
    where thread_id=p_thread and sender_id=actor and client_request_id=p_request;
  if found then return message_id; end if;
  if (select count(*) from public.chat_messages where sender_id=actor and created_at>clock_timestamp()-interval '1 minute') >= 20 then
    raise exception 'messaging_rate_limit' using errcode = 'P0001';
  end if;
  insert into public.chat_messages(thread_id,sender_id,client_request_id,body,created_at)
  values (p_thread,actor,p_request,btrim(p_body),clock_timestamp()) returning id into message_id;

  insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id,thread_id)
  select distinct candidate,'message',message_id::text,message_id,p_thread
  from public.chat_threads t
  cross join lateral (
    select t.requester_id as candidate union select t.counterpart_id
    union select g.teacher_id from public.learning_groups g where g.id=t.group_id
    union select m.student_id from public.group_members m where m.group_id=t.group_id
  ) recipients
  where t.id=p_thread and candidate<>actor and liveschool_internal.messaging_member(p_thread,candidate)
  on conflict do nothing;
  perform liveschool_internal.messaging_signal(actor);
  return message_id;
end;
$$;

create function liveschool_internal.signal_notification_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform liveschool_internal.messaging_signal(new.recipient_id);
  return new;
end;
$$;
revoke all on function liveschool_internal.signal_notification_insert() from public,anon,authenticated;
create trigger signal_notification_insert after insert on public.in_app_notifications
for each row execute function liveschool_internal.signal_notification_insert();

create function public.mark_message_thread_read(p_thread uuid,p_message uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare changed integer;
begin
  if not liveschool_internal.messaging_can_read(p_thread) then raise exception 'messaging_denied' using errcode = '42501'; end if;
  if not exists(select 1 from public.chat_messages where id=p_message and thread_id=p_thread) then return false; end if;
  insert into public.chat_participants as membership(thread_id,user_id,last_read_message)
  values (p_thread,auth.uid(),p_message)
  on conflict(thread_id,user_id) do update set last_read_message=excluded.last_read_message
  where membership.last_read_message is null or exists (
    select 1 from public.chat_messages previous,public.chat_messages next
    where previous.id=membership.last_read_message and next.id=excluded.last_read_message
      and (previous.created_at,previous.id)<(next.created_at,next.id)
  );
  update public.in_app_notifications n set read_at=clock_timestamp()
  where n.recipient_id=auth.uid() and n.thread_id=p_thread and n.read_at is null and exists (
    select 1 from public.chat_messages seen, public.chat_messages boundary
    where seen.id=n.source_id and boundary.id=p_message and (seen.created_at,seen.id)<=(boundary.created_at,boundary.id)
  );
  get diagnostics changed=row_count;
  if changed>0 then perform liveschool_internal.messaging_signal(auth.uid()); end if;
  return true;
end;
$$;

revoke all on function public.open_message_thread(text,uuid,uuid),public.message_administration_queue(),
  public.assign_message_case(uuid,uuid),public.send_message(uuid,uuid,text),public.mark_message_thread_read(uuid,uuid) from public,anon,authenticated;
grant execute on function public.open_message_thread(text,uuid,uuid), public.message_administration_queue(),
  public.assign_message_case(uuid,uuid),public.send_message(uuid,uuid,text),public.mark_message_thread_read(uuid,uuid) to authenticated;

create function public.messaging_thread_list()
returns table(id uuid, title text, kind text, unread bigint, latest_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select t.id,
    case t.kind when 'group' then g.name when 'academic' then p.display_name || ' · ' || c.title
      else coalesce(p.display_name,'الإدارة') end,
    t.kind,
    (select count(*) from public.chat_messages m
      where m.thread_id=t.id and m.sender_id<>auth.uid()
        and (seen.id is null or (m.created_at,m.id)>(seen.created_at,seen.id))),
    coalesce(latest.created_at,t.created_at)
  from public.chat_threads t
  left join public.learning_groups g on g.id=t.group_id
  left join public.courses c on c.id=t.course_id
  left join public.profiles p on p.user_id=case when t.requester_id=auth.uid() then t.counterpart_id else t.requester_id end
  left join public.chat_participants r on r.thread_id=t.id and r.user_id=auth.uid()
  left join public.chat_messages seen on seen.id=r.last_read_message
  left join lateral (select m.created_at from public.chat_messages m where m.thread_id=t.id
    order by m.created_at desc,m.id desc limit 1) latest on true
  where liveschool_internal.messaging_can_read(t.id)
  order by coalesce(latest.created_at,t.created_at) desc,t.id;
$$;

create function public.messaging_contact_list()
returns table(kind text, scope uuid, counterpart uuid, title text)
language sql stable security definer set search_path = '' as $$
  with actor as (select auth.uid() as id),
  academic as (
    select c.id,c.teacher_id,e.student_id,c.title
    from public.courses c join public.course_enrollments e on e.course_id=c.id
    where c.status='published' and e.status='active' and c.teacher_id is not null
    union
    select c.id,g.teacher_id,e.student_id,c.title
    from public.courses c join public.course_enrollments e on e.course_id=c.id
    join public.learning_groups g on g.course_id=c.id and g.active
    join public.group_members m on m.group_id=g.id and m.student_id=e.student_id
    where c.status='published' and e.status='active'
  ), pairs as (
    select a.*, a.student_id as learner from academic a
    union
    select a.*, g.guardian_id from academic a join public.guardian_links g on g.student_id=a.student_id
  )
  select distinct 'academic',p.id,other.id,pr.display_name || ' · ' || p.title
  from pairs p cross join actor
  cross join lateral (select case when p.learner=actor.id then p.teacher_id else p.learner end as id) other
  join public.profiles pr on pr.user_id=other.id
  where actor.id in (p.teacher_id,p.learner) and p.teacher_id<>p.learner
    and liveschool_internal.messaging_academic(p.learner,p.teacher_id,p.id)
  union all
  select 'group',g.id,null,g.name from public.learning_groups g cross join actor
  where g.active and ((g.teacher_id=actor.id and liveschool_internal.messaging_active(actor.id,array['teacher']))
    or (liveschool_internal.messaging_active(actor.id,array['student']) and exists (
      select 1 from public.group_members m where m.group_id=g.id and m.student_id=actor.id
    )));
$$;

create function public.messaging_case_assignees()
returns table(id uuid, name text)
language sql stable security definer set search_path = '' as $$
  select p.user_id,p.display_name from public.profiles p
  where liveschool_internal.messaging_active(auth.uid(),array['owner'])
    and liveschool_internal.messaging_active(p.user_id,array['owner','admin'])
  order by p.display_name,p.user_id;
$$;

create table liveschool_internal.announcement_batches (
  publisher_id uuid not null references public.profiles(user_id),
  request_id uuid not null,
  created_at timestamptz not null default clock_timestamp(),
  primary key(publisher_id,request_id)
);
alter table liveschool_internal.announcement_batches enable row level security;
revoke all on liveschool_internal.announcement_batches from public,anon,authenticated;
create index messaging_announcement_rate on liveschool_internal.announcement_batches(publisher_id,created_at);

create function public.publish_in_app_announcement(p_audience text,p_target text,p_body text,p_request uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare added integer;
begin
  if not liveschool_internal.messaging_active(auth.uid(),array['owner','admin']) then
    raise exception 'messaging_denied' using errcode='42501';
  end if;
  if p_request is null or p_body is null or p_body !~ '[^[:space:]]' or octet_length(p_body)>8000 or char_length(btrim(p_body)) not between 1 and 2000
    or p_target is null or p_audience not in ('role','group','grade','user') or p_audience is null then
    raise exception 'messaging_invalid' using errcode='22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(auth.uid()::text||':announcement',0));
  if exists(select 1 from liveschool_internal.announcement_batches where publisher_id=auth.uid() and request_id=p_request) then
    return 0;
  end if;
  if (select count(*) from liveschool_internal.announcement_batches where publisher_id=auth.uid()
      and created_at>clock_timestamp()-interval '1 minute')>=5 then
    raise exception 'messaging_rate_limit' using errcode='P0001';
  end if;
  insert into liveschool_internal.announcement_batches(publisher_id,request_id) values(auth.uid(),p_request);
  insert into public.in_app_notifications(recipient_id,event_type,event_key,detail)
  select p.user_id,'announcement',auth.uid()::text||':'||p_request::text,btrim(p_body)
  from public.profiles p where p.status='active' and liveschool_internal.messaging_active(p.user_id) and case p_audience
    when 'user' then p.user_id::text=p_target
    when 'role' then liveschool_internal.messaging_active(p.user_id,array[p_target])
    when 'group' then exists (
      select 1 from public.learning_groups g
      where g.id::text=p_target and g.active and (
        (g.teacher_id=p.user_id and liveschool_internal.messaging_active(p.user_id,array['teacher']))
        or (liveschool_internal.messaging_active(p.user_id,array['student']) and exists (
          select 1 from public.group_members m where m.group_id=g.id and m.student_id=p.user_id))
      )
    )
    when 'grade' then exists (
      select 1 from public.courses c join public.course_enrollments e on e.course_id=c.id
      where c.grade_id=p_target and c.status='published' and e.status='active'
        and e.student_id=p.user_id and liveschool_internal.messaging_active(p.user_id,array['student'])
    )
    else false end
  on conflict do nothing;
  get diagnostics added=row_count;
  return added;
end;
$$;

revoke all on function public.messaging_thread_list(),public.messaging_contact_list(),public.messaging_case_assignees(),
  public.publish_in_app_announcement(text,text,text,uuid) from public,anon,authenticated;
grant execute on function public.messaging_thread_list(),public.messaging_contact_list(),public.messaging_case_assignees(),
  public.publish_in_app_announcement(text,text,text,uuid) to authenticated;

create function liveschool_internal.notify_event(
  p_user uuid,p_type text,p_key text,p_source uuid,p_learner uuid default null
) returns void language sql security definer set search_path = '' as $$
  insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id,learner_id)
  select p_user,p_type,p_key,p_source,p_learner where liveschool_internal.messaging_active(p_user)
  on conflict do nothing;
$$;

create function liveschool_internal.notify_learner(
  p_student uuid,p_type text,p_key text,p_source uuid
) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not liveschool_internal.messaging_active(p_student,array['student']) then return; end if;
  perform liveschool_internal.notify_event(p_student,p_type,p_key,p_source);
  perform liveschool_internal.notify_event(g.guardian_id,p_type,p_key||':'||p_student::text,p_source,p_student)
    from public.guardian_links g where g.student_id=p_student
      and liveschool_internal.messaging_active(g.guardian_id,array['parent']);
end;
$$;

create function liveschool_internal.notify_session(p_session uuid,p_type text,p_key text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform liveschool_internal.notify_event(s.teacher_id,p_type,p_key,p_session)
    from public.class_sessions s where s.id=p_session
      and liveschool_internal.messaging_active(s.teacher_id,array['teacher']);
  perform liveschool_internal.notify_learner(r.student_id,p_type,p_key,p_session)
    from public.session_roster_entries r where r.session_id=p_session;
end;
$$;

create function liveschool_internal.notify_application_event()
returns trigger language plpgsql security definer set search_path = '' as $$
declare key text := pg_current_xact_id()::text;
begin
  case tg_table_name
    when 'course_enrollments' then
      if new.status in ('active','declined') and old.status is distinct from new.status then
        perform liveschool_internal.notify_event(new.requester_id,'enrollment_'||new.status,
          new.course_id::text||':'||key,new.course_id);
        if new.student_id is distinct from new.requester_id then
          perform liveschool_internal.notify_event(new.student_id,'enrollment_'||new.status,
            new.course_id::text||':'||key,new.course_id);
        end if;
      end if;
    when 'course_assignments' then
      perform liveschool_internal.notify_learner(e.student_id,'assignment_new',new.id::text,new.id)
        from public.course_enrollments e where e.course_id=new.course_id and e.status='active';
    when 'course_assignment_submissions' then
      perform liveschool_internal.notify_event(c.teacher_id,'assignment_submitted',
        new.assignment_id::text||':'||new.student_id::text||':'||key,new.assignment_id)
        from public.course_assignments a join public.courses c on c.id=a.course_id where a.id=new.assignment_id
          and liveschool_internal.messaging_active(c.teacher_id,array['teacher']);
    when 'class_sessions' then
      if (old.title,old.starts_at,old.ends_at,old.status) is distinct from (new.title,new.starts_at,new.ends_at,new.status) then
        perform liveschool_internal.notify_session(new.id,
          case when new.status='cancelled' then 'session_cancelled' else 'session_changed' end,new.id::text||':'||key);
      end if;
    when 'session_attendance' then
      if tg_op='INSERT' or old.status is distinct from new.status then
        perform liveschool_internal.notify_learner(new.student_id,'attendance_changed',
          new.session_id::text||':'||new.student_id::text||':'||key,new.session_id);
      end if;
    when 'teacher_applications' then
      if old.status is distinct from new.status then
        perform liveschool_internal.notify_event(new.requester_id,'teacher_application',new.id::text||':'||key,new.id);
      end if;
    when 'support_replies' then
      perform liveschool_internal.notify_event(candidate,'support_reply',new.id::text,r.id)
        from public.support_requests r
        cross join lateral (select r.requester_id as candidate union select r.assigned_staff_id
          union select r.escalated_manager_id) recipients
        where r.id=new.request_id and candidate<>new.author_id
          and liveschool_internal.messaging_ticket(r.id,candidate);
    else null;
  end case;
  return new;
end;
$$;

create trigger notify_enrollment_decision after update of status on public.course_enrollments
for each row execute function liveschool_internal.notify_application_event();
create trigger notify_new_assignment after insert on public.course_assignments
for each row execute function liveschool_internal.notify_application_event();
create trigger notify_assignment_submission after insert or update of response on public.course_assignment_submissions
for each row execute function liveschool_internal.notify_application_event();
create trigger notify_session_change after update of title,starts_at,ends_at,status on public.class_sessions
for each row execute function liveschool_internal.notify_application_event();
create trigger notify_attendance_change after insert or update of status on public.session_attendance
for each row execute function liveschool_internal.notify_application_event();
create trigger notify_teacher_review after update of status on public.teacher_applications
for each row execute function liveschool_internal.notify_application_event();
create trigger notify_support_response after insert on public.support_replies
for each row execute function liveschool_internal.notify_application_event();

create function liveschool_internal.notify_upcoming_sessions()
returns void language sql security definer set search_path = '' as $$
  select liveschool_internal.notify_session(s.id,'session_upcoming',s.id::text||':'||extract(epoch from s.starts_at)::text)
  from public.class_sessions s where s.status='scheduled' and s.starts_at>now()
    and s.starts_at<=now()+interval '1 hour';
$$;
revoke all on function liveschool_internal.notify_event(uuid,text,text,uuid,uuid),
  liveschool_internal.notify_learner(uuid,text,text,uuid),liveschool_internal.notify_session(uuid,text,text),
  liveschool_internal.notify_application_event(),liveschool_internal.notify_upcoming_sessions() from public,anon,authenticated;

alter table public.support_replies add column client_request_id uuid;
create unique index support_reply_request_key on public.support_replies(request_id,author_id,client_request_id);
create index support_reply_history on public.support_replies(request_id,created_at,id);

create function liveschool_internal.messaging_ticket(p_ticket uuid,p_actor uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.support_requests r where r.id=p_ticket and (
    (r.requester_id=p_actor and liveschool_internal.messaging_active(p_actor))
    or (r.assigned_staff_id=p_actor and (
      (r.service_category='technical' and liveschool_internal.messaging_active(p_actor,array['support']))
      or (r.service_category in ('general','registration','enrollment','complaint')
        and liveschool_internal.messaging_active(p_actor,array['customer_service']))
    ))
    or (r.escalated_manager_id=p_actor and liveschool_internal.messaging_active(p_actor,array['manager']))
  ));
$$;

create function public.messaging_tickets()
returns table(id uuid,title text,status text,created_at timestamptz,unread bigint)
language sql stable security definer set search_path = '' as $$
  select r.id,r.title,r.status,r.created_at,
    (select count(*) from public.in_app_notifications n where n.source_id=r.id
       and n.recipient_id=auth.uid() and n.event_type='support_reply' and n.read_at is null)
  from public.support_requests r where liveschool_internal.messaging_ticket(r.id,auth.uid())
  order by r.created_at desc,r.id desc;
$$;

create function public.messaging_ticket_history(p_ticket uuid,p_before timestamptz,p_before_id uuid)
returns table(id uuid,body text,created_at timestamptz,mine boolean)
language sql stable security definer set search_path = '' as $$
  select lines.id,lines.body,lines.created_at,lines.author_id=auth.uid()
  from (
    select r.id,r.details as body,r.created_at,r.requester_id as author_id
    from public.support_requests r where r.id=p_ticket
    union all
    select a.id,a.body,a.created_at,a.author_id from public.support_replies a where a.request_id=p_ticket
  ) lines
  where liveschool_internal.messaging_ticket(p_ticket,auth.uid())
    and (p_before is null or (lines.created_at,lines.id)<(p_before,p_before_id))
  order by lines.created_at desc,lines.id desc limit 41;
$$;

create function public.messaging_reply_to_ticket(p_ticket uuid,p_request uuid,p_body text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  ticket public.support_requests%rowtype;
  reply_id uuid;
begin
  if actor is null or p_request is null or p_body is null or p_body !~ '[^[:space:]]' or octet_length(p_body)>8000 or char_length(btrim(p_body)) not between 3 and 2000 then
    raise exception 'messaging_invalid' using errcode='22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(actor::text||':ticket',0));
  select * into ticket from public.support_requests where id=p_ticket for update;
  if not found or not liveschool_internal.messaging_ticket(p_ticket,actor) then
    raise exception 'messaging_denied' using errcode='42501';
  end if;
  select id into reply_id from public.support_replies where request_id=p_ticket and author_id=actor and client_request_id=p_request;
  if found then return reply_id; end if;
  if ticket.status='resolved' then raise exception 'messaging_denied' using errcode='42501'; end if;
  if (select count(*) from public.support_replies where author_id=actor and client_request_id is not null
        and created_at>clock_timestamp()-interval '1 minute')>=10 then
    raise exception 'messaging_rate_limit' using errcode='P0001';
  end if;
  insert into public.support_replies(request_id,author_id,body,client_request_id)
  values (p_ticket,actor,btrim(p_body),p_request) returning id into reply_id;
  if ticket.requester_id is distinct from actor then
    insert into public.support_request_activity(request_id,actor_id,event_type) values (p_ticket,actor,'reply');
  end if;
  return reply_id;
end;
$$;

revoke all on function liveschool_internal.messaging_ticket(uuid,uuid),
  public.messaging_tickets(),public.messaging_ticket_history(uuid,timestamptz,uuid),
  public.messaging_reply_to_ticket(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.messaging_tickets(),public.messaging_ticket_history(uuid,timestamptz,uuid),
  public.messaging_reply_to_ticket(uuid,uuid,text) to authenticated;

create function liveschool_internal.messaging_support_notification_visible(p_ticket uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select liveschool_internal.messaging_ticket(p_ticket,auth.uid());
$$;
revoke all on function liveschool_internal.messaging_support_notification_visible(uuid) from public,anon,authenticated;
grant execute on function liveschool_internal.messaging_support_notification_visible(uuid) to authenticated;
create function liveschool_internal.messaging_guardian_notification_visible(p_learner uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select liveschool_internal.messaging_active(auth.uid(),array['parent'])
    and liveschool_internal.messaging_active(p_learner,array['student'])
    and exists(select 1 from public.guardian_links g where g.guardian_id=auth.uid() and g.student_id=p_learner);
$$;
revoke all on function liveschool_internal.messaging_guardian_notification_visible(uuid) from public,anon,authenticated;
grant execute on function liveschool_internal.messaging_guardian_notification_visible(uuid) to authenticated;
alter policy "Read own authorized notifications" on public.in_app_notifications using (
  recipient_id=(select auth.uid()) and (select liveschool_internal.messaging_is_active())
  and (thread_id is null or liveschool_internal.messaging_can_read(thread_id))
  and (learner_id is null or liveschool_internal.messaging_guardian_notification_visible(learner_id))
  and (event_type<>'support_reply' or liveschool_internal.messaging_support_notification_visible(source_id))
);

create function public.mark_notifications_read(p_id uuid default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare changed integer;
begin
  if not liveschool_internal.messaging_active(auth.uid()) then return 0; end if;
  update public.in_app_notifications n set read_at=clock_timestamp()
  where n.recipient_id=auth.uid() and (p_id is null or n.id=p_id) and n.read_at is null
    and (n.thread_id is null or liveschool_internal.messaging_can_read(n.thread_id))
    and (n.learner_id is null or liveschool_internal.messaging_guardian_notification_visible(n.learner_id))
    and (n.event_type<>'support_reply' or liveschool_internal.messaging_support_notification_visible(n.source_id));
  get diagnostics changed=row_count;
  if changed>0 then perform liveschool_internal.messaging_signal(auth.uid()); end if;
  return changed;
end;
$$;

revoke all on function public.mark_notifications_read(uuid) from public,anon,authenticated;
grant execute on function public.mark_notifications_read(uuid) to authenticated;

alter table public.support_requests add column client_request_id uuid;
create unique index support_ticket_request_key on public.support_requests(requester_id,client_request_id);

create function public.messaging_open_ticket(p_request uuid,p_title text,p_body text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  ticket uuid;
  contact text;
  label text;
begin
  if p_request is null or p_title is null or p_body is null
    or p_title !~ '[^[:space:]]' or octet_length(p_title)>480 or char_length(btrim(p_title)) not between 3 and 120
    or p_body !~ '[^[:space:]]' or octet_length(p_body)>8000 or char_length(btrim(p_body)) not between 3 and 2000 then
    raise exception 'messaging_invalid' using errcode='22023';
  end if;
  if not liveschool_internal.messaging_active(actor) then raise exception 'messaging_denied' using errcode='42501'; end if;
  select u.email,p.display_name into contact,label from auth.users u
  join public.profiles p on p.user_id=u.id where u.id=actor and u.email_confirmed_at is not null;
  if nullif(contact,'') is null then raise exception 'messaging_denied' using errcode='42501'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(actor::text||':ticket-open',0));
  select id into ticket from public.support_requests where requester_id=actor and client_request_id=p_request;
  if found then return ticket; end if;
  if (select count(*) from public.support_requests where requester_id=actor and created_at>clock_timestamp()-interval '1 day')>=3 then
    raise exception 'messaging_rate_limit' using errcode='P0001';
  end if;
  insert into public.support_requests(requester_id,contact_name,contact_email,title,details,status,client_request_id)
  values(actor,label,contact,btrim(p_title),btrim(p_body),'new',p_request) returning id into ticket;
  return ticket;
end;
$$;
revoke all on function public.messaging_open_ticket(uuid,text,text) from public,anon,authenticated;
grant execute on function public.messaging_open_ticket(uuid,text,text) to authenticated;

create function public.messaging_thread_history(p_thread uuid,p_before timestamptz,p_before_id uuid)
returns table(id uuid,body text,created_at timestamptz,mine boolean,sender_name text)
language sql stable security definer set search_path = '' as $$
  select m.id,m.body,m.created_at,m.sender_id=auth.uid(),p.display_name
  from public.chat_messages m join public.profiles p on p.user_id=m.sender_id
  where m.thread_id=p_thread and liveschool_internal.messaging_can_read(p_thread)
    and (p_before is null or (m.created_at,m.id)<(p_before,p_before_id))
  order by m.created_at desc,m.id desc limit 41;
$$;
revoke all on function public.messaging_thread_history(uuid,timestamptz,uuid) from public,anon,authenticated;
grant execute on function public.messaging_thread_history(uuid,timestamptz,uuid) to authenticated;


create function public.mark_messaging_ticket_read(p_ticket uuid,p_reply uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare changed integer;
begin
  if not liveschool_internal.messaging_ticket(p_ticket,auth.uid()) then return false; end if;
  update public.in_app_notifications n set read_at=clock_timestamp()
  where n.recipient_id=auth.uid() and n.event_type='support_reply'
    and n.source_id=p_ticket and n.read_at is null and exists (
      select 1 from public.support_replies seen,public.support_replies boundary
      where seen.request_id=p_ticket and boundary.request_id=p_ticket
        and seen.id::text=n.event_key and boundary.id=p_reply
        and (seen.created_at,seen.id)<=(boundary.created_at,boundary.id)
    );
  get diagnostics changed=row_count;
  if changed>0 then perform liveschool_internal.messaging_signal(auth.uid()); end if;
  return true;
end;
$$;
revoke all on function public.mark_messaging_ticket_read(uuid,uuid) from public,anon,authenticated;
grant execute on function public.mark_messaging_ticket_read(uuid,uuid) to authenticated;
