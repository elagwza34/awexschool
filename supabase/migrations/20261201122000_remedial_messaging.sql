begin;
alter table public.chat_threads add column remedial_class_id uuid references public.remedial_classes(id);
alter table public.chat_threads drop constraint messaging_thread_scope;
alter table public.chat_threads add constraint messaging_thread_scope check (
    (remedial_class_id is null and ((kind = 'group' and group_id is not null and course_id is null and requester_id is null and counterpart_id is null)
    or (kind = 'academic' and group_id is null and course_id is not null and requester_id is not null
      and counterpart_id is not null and requester_id <> counterpart_id)
    or (kind = 'administration' and group_id is null and course_id is null and requester_id is not null
      and requester_id is distinct from counterpart_id)
    ))
    or (kind='remedial' and remedial_class_id is not null and group_id is null and course_id is null
      and requester_id is null and counterpart_id is null)
);
create unique index chat_remedial_class on public.chat_threads(remedial_class_id) where remedial_class_id is not null;

create function liveschool_internal.remedial_chat_member(p_class uuid,p_user uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.remedial_classes c where c.id=p_class and c.status='active'
    and ((c.teacher_id=p_user and liveschool_internal.messaging_active(p_user,array['teacher']))
      or (liveschool_internal.messaging_active(p_user,array['student']) and exists(
        select 1 from public.remedial_memberships m where m.class_id=c.id and m.student_id=p_user and m.removed_at is null))));
$$;
revoke all on function liveschool_internal.remedial_chat_member(uuid,uuid) from public,anon,authenticated,service_role;

create function public.open_remedial_thread(p_class uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
  perform 1 from public.remedial_classes where id=p_class for share;
  if not liveschool_internal.remedial_chat_member(p_class,auth.uid()) then raise insufficient_privilege; end if;
  insert into public.chat_threads(kind,remedial_class_id) values('remedial',p_class)
    on conflict(remedial_class_id) where remedial_class_id is not null do nothing returning id into result;
  if result is null then select id into result from public.chat_threads where remedial_class_id=p_class; end if;
  return result;
end;
$$;
revoke all on function public.open_remedial_thread(uuid) from public,anon,service_role;
grant execute on function public.open_remedial_thread(uuid) to authenticated;

create or replace function liveschool_internal.messaging_member(p_thread uuid, p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.chat_threads t
    where t.id = p_thread and case t.kind
      when 'academic' then p_user in (t.requester_id,t.counterpart_id)
        and liveschool_internal.messaging_academic(t.requester_id,t.counterpart_id,t.course_id)
      when 'group' then exists (
        select 1 from public.learning_groups g where g.id = t.group_id and g.active and (
          (g.teacher_id = p_user and liveschool_internal.messaging_active(p_user,array['teacher']))
          or (liveschool_internal.messaging_active(p_user,array['student'])
            and finance.access_allowed(p_user,g.course_id,g.id) and exists (
            select 1 from public.group_members m where m.group_id = g.id and m.student_id = p_user
          ))
        )
      )
      when 'remedial' then liveschool_internal.remedial_chat_member(t.remedial_class_id,p_user)
      when 'administration' then liveschool_internal.messaging_active(t.requester_id,array['student','teacher','parent'])
        and (p_user = t.requester_id or (p_user = t.counterpart_id
          and liveschool_internal.messaging_active(p_user,array['owner','admin'])))
      else false end
  );
$$;

create or replace function public.messaging_thread_list()
returns table(id uuid, title text, kind text, unread bigint, latest_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select t.id,
    case t.kind when 'remedial' then rc.name when 'group' then g.name when 'academic' then p.display_name || ' · ' || c.title
      else coalesce(p.display_name,'الإدارة') end,
    t.kind,
    (select count(*) from public.chat_messages m
      where m.thread_id=t.id and m.sender_id<>auth.uid()
        and (seen.id is null or (m.created_at,m.id)>(seen.created_at,seen.id))),
    coalesce(latest.created_at,t.created_at)
  from public.chat_threads t
  left join public.remedial_classes rc on rc.id=t.remedial_class_id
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

create or replace function public.send_message(p_thread uuid,p_request uuid,p_body text)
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
    union select c.teacher_id from public.remedial_classes c where c.id=t.remedial_class_id
    union select m.student_id from public.remedial_memberships m where m.class_id=t.remedial_class_id and m.removed_at is null
  ) recipients
  where t.id=p_thread and candidate<>actor and liveschool_internal.messaging_member(p_thread,candidate)
  on conflict do nothing;
  perform liveschool_internal.messaging_signal(actor);
  return message_id;
end;
$$;
create function liveschool_internal.remedial_inbox_event()
returns trigger language plpgsql security definer set search_path='' as $$
declare c public.remedial_classes;
begin
  select * into c from public.remedial_classes where id=new.class_id;
  if new.event='teacher' then
    if new.before_value is not null then perform liveschool_internal.messaging_signal(new.before_value::uuid); end if;
    if c.status in ('scheduled','active') then
      perform liveschool_internal.notify_event(c.teacher_id,'remedial_teacher',new.id::text,c.id);
    end if;
  elsif new.event='student_added' and c.status in ('scheduled','active') then
    perform liveschool_internal.notify_event(new.after_value::uuid,'remedial_membership',new.id::text,c.id);
  elsif new.event='student_removed' then
    perform liveschool_internal.messaging_signal(new.after_value::uuid);
  elsif new.event='status' then
    if new.after_value='scheduled' then
      perform liveschool_internal.notify_event(c.teacher_id,'remedial_teacher',new.id::text,c.id);
      perform liveschool_internal.notify_event(m.student_id,'remedial_membership',new.id::text,c.id)
        from public.remedial_memberships m where m.class_id=c.id and m.removed_at is null;
    else
      perform liveschool_internal.messaging_signal(c.teacher_id) where c.teacher_id is not null;
      perform liveschool_internal.messaging_signal(m.student_id)
        from public.remedial_memberships m where m.class_id=c.id and m.removed_at is null;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function liveschool_internal.remedial_inbox_event() from public,anon,authenticated,service_role;
create trigger remedial_inbox_event after insert on public.remedial_activity
  for each row execute function liveschool_internal.remedial_inbox_event();
commit;
