begin;
set local lock_timeout='4s';
-- send_message emits one receipt per authorized recipient at send time. Missing evidence denies access.
create index if not exists message_audience_lookup on public.in_app_notifications(recipient_id,thread_id,source_id)
 where event_type='message';
create function liveschool_internal.message_visible(p_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from public.chat_messages m join public.chat_threads t on t.id=m.thread_id
 where m.id=p_id and case when t.kind in ('group','remedial') then
   liveschool_internal.messaging_active(auth.uid(),array['teacher','student'])
   and (m.sender_id=auth.uid() or exists(select from public.in_app_notifications n
     where n.recipient_id=auth.uid() and n.event_type='message' and n.thread_id=t.id and n.source_id=m.id))
 else liveschool_internal.messaging_can_read(t.id) end);
$$;
revoke all on function liveschool_internal.message_visible(uuid) from public,anon;
grant execute on function liveschool_internal.message_visible(uuid) to authenticated;
alter policy "Read messages in joined threads" on public.chat_messages using (liveschool_internal.message_visible(id));
create or replace function public.messaging_thread_history(p_thread uuid,p_before timestamptz,p_before_id uuid)
returns table(id uuid,body text,created_at timestamptz,mine boolean,sender_name text)
language sql stable security definer set search_path = '' as $$
  select m.id,m.body,m.created_at,m.sender_id=auth.uid(),p.display_name
  from public.chat_messages m join public.profiles p on p.user_id=m.sender_id
  where m.thread_id=p_thread and liveschool_internal.message_visible(m.id)
    and (p_before is null or (m.created_at,m.id)<(p_before,p_before_id))
  order by m.created_at desc,m.id desc limit 41;
$$;
create or replace function public.messaging_thread_list()
returns table(id uuid, title text, kind text, unread bigint, latest_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select t.id,
    case t.kind when 'remedial' then rc.name when 'group' then g.name when 'academic' then p.display_name || ' · ' || c.title
      else coalesce(p.display_name,'الإدارة') end,
    t.kind,
    (select count(*) from public.chat_messages m
      where m.thread_id=t.id and liveschool_internal.message_visible(m.id) and m.sender_id<>auth.uid()
        and (seen.id is null or (m.created_at,m.id)>(seen.created_at,seen.id))),
    coalesce(latest.created_at,t.created_at)
  from public.chat_threads t
  left join public.remedial_classes rc on rc.id=t.remedial_class_id
  left join public.learning_groups g on g.id=t.group_id
  left join public.courses c on c.id=t.course_id
  left join public.profiles p on p.user_id=case when t.requester_id=auth.uid() then t.counterpart_id else t.requester_id end
  left join public.chat_participants r on r.thread_id=t.id and r.user_id=auth.uid()
  left join public.chat_messages seen on seen.id=r.last_read_message
  left join lateral (select m.created_at from public.chat_messages m where m.thread_id=t.id and liveschool_internal.message_visible(m.id)
    order by m.created_at desc,m.id desc limit 1) latest on true
  where liveschool_internal.messaging_can_read(t.id) or (t.kind in ('group','remedial') and latest.created_at is not null)
  order by coalesce(latest.created_at,t.created_at) desc,t.id;
$$;
create function liveschool_internal.provision_class_chat() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='learning_groups' then
   insert into public.chat_threads(kind,group_id) values('group',new.id) on conflict(group_id) do nothing;
 else
   insert into public.chat_threads(kind,remedial_class_id) values('remedial',new.id)
     on conflict(remedial_class_id) where remedial_class_id is not null do nothing;
 end if;
 return new;
end $$;
revoke all on function liveschool_internal.provision_class_chat() from public,anon,authenticated;
create trigger provision_group_thread after insert on public.learning_groups for each row execute function liveschool_internal.provision_class_chat();
create trigger provision_remedial_thread after insert on public.remedial_classes for each row execute function liveschool_internal.provision_class_chat();
commit;
