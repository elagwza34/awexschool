begin;
set local lock_timeout='4s';
create table liveschool_internal.thread_options(
 actor uuid references public.profiles(user_id), thread uuid references public.chat_threads,
 muted boolean not null, archived boolean not null, primary key(actor,thread)
);
create table liveschool_internal.thread_pins(
 thread uuid primary key references public.chat_threads, message uuid references public.chat_messages,
 actor uuid not null references public.profiles(user_id), changed timestamptz not null default clock_timestamp()
);
alter table liveschool_internal.thread_options enable row level security;
alter table liveschool_internal.thread_pins enable row level security;
revoke all on liveschool_internal.thread_options,liveschool_internal.thread_pins from public,anon,authenticated;

create function public.thread_options(p_thread uuid,p_muted boolean,p_archived boolean)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not coalesce(liveschool_internal.messaging_member(p_thread,auth.uid()),false) then raise insufficient_privilege;end if;
 insert into liveschool_internal.thread_options values(auth.uid(),p_thread,p_muted,p_archived)
 on conflict(actor,thread) do update set muted=excluded.muted,archived=excluded.archived;
 return true;
end $$;
-- Keep delivery evidence for historical visibility. Only silence the message bell.
create function liveschool_internal.quiet_message() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select from liveschool_internal.thread_options where actor=new.recipient_id and thread=new.thread_id and muted)
 then new.read_at:=clock_timestamp();end if;
 return new;
end $$;
revoke all on function liveschool_internal.quiet_message() from public,anon,authenticated;
create trigger quiet_message before insert on public.in_app_notifications for each row
 when(new.event_type='message') execute function liveschool_internal.quiet_message();

create function public.pin_class_message(p_thread uuid,p_message uuid)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not coalesce(liveschool_internal.messaging_active(auth.uid(),array['teacher']) and liveschool_internal.messaging_member(p_thread,auth.uid()),false)
 or not exists(select from public.chat_threads t where t.id=p_thread and t.kind in ('group','remedial')
   and (exists(select from public.learning_groups g where g.id=t.group_id and g.teacher_id=auth.uid())
    or exists(select from public.remedial_classes r where r.id=t.remedial_class_id and r.teacher_id=auth.uid())))
 then raise insufficient_privilege;end if;
 if p_message is not null and not exists(select from public.chat_messages m where m.thread_id=p_thread
    and m.id=p_message and liveschool_internal.message_visible(m.id)) then raise insufficient_privilege;end if;
 insert into liveschool_internal.thread_pins(thread,message,actor) values(p_thread,p_message,auth.uid())
 on conflict(thread) do update set message=excluded.message,actor=excluded.actor,changed=clock_timestamp();
 return true;
end $$;
create function public.my_thread_controls() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_object_agg(t.id,jsonb_build_object('muted',coalesce(o.muted,false),'archived',coalesce(o.archived,false),
 'pin',m.id,'text',m.body,'seen',case when t.kind='academic' and auth.uid() in (t.requester_id,t.counterpart_id)
 then (select jsonb_build_object('id',msg.id,'at',msg.created_at) from public.chat_participants cp join public.chat_messages msg
 on msg.id=cp.last_read_message and msg.thread_id=t.id where cp.thread_id=t.id
 and cp.user_id=case when t.requester_id=auth.uid() then t.counterpart_id else t.requester_id end and liveschool_internal.message_visible(msg.id)) end)),'{}'::jsonb)
 from public.chat_threads t left join liveschool_internal.thread_options o on o.thread=t.id and o.actor=auth.uid()
 left join liveschool_internal.thread_pins p on p.thread=t.id
 left join public.chat_messages m on m.id=p.message and m.thread_id=t.id and liveschool_internal.message_visible(m.id)
 where liveschool_internal.messaging_member(t.id,auth.uid())
$$;
revoke all on function public.my_thread_controls(),public.pin_class_message(uuid,uuid),public.thread_options(uuid,boolean,boolean) from public,anon;
grant execute on function public.my_thread_controls(),public.pin_class_message(uuid,uuid),public.thread_options(uuid,boolean,boolean) to authenticated;
commit;
