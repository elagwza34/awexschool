begin;
set local lock_timeout='3s';
set local statement_timeout='30s';

do $guard$ begin if not not exists(select from pg_proc where pronamespace='public'::regnamespace and proname in ('can_submit_file','thread_files','qualification_files','verify_qualification')) then raise exception 'Unexpected existing RPC';end if;end $guard$;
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
set local lock_timeout='4s';
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('portal-private','portal-private',false,10485760,array['application/pdf','image/png','image/jpeg','audio/ogg','audio/webm']);
create function liveschool_internal.portal_file_visible(p_name text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from liveschool_internal.portal_files f where name=p_name and
 case when message_id is not null then liveschool_internal.message_visible(message_id)
 else (owner_id=auth.uid() and liveschool_internal.has_active_role(auth.uid(),array['teacher']))
 or liveschool_internal.has_active_role(auth.uid(),array['admin']) end)
$$;
revoke all on function liveschool_internal.portal_file_visible(text) from public,anon;
grant execute on function liveschool_internal.portal_file_visible(text) to authenticated;
create policy "Portal audience" on storage.objects for select to authenticated
 using(bucket_id='portal-private' and liveschool_internal.portal_file_visible(name));
create policy "Isolate portal objects" on storage.objects as restrictive for select to authenticated
 using(bucket_id<>'portal-private' or liveschool_internal.portal_file_visible(name));
create policy "No anonymous portal files" on storage.objects as restrictive for select to anon using(bucket_id<>'portal-private');
create policy "Portal files require server validation" on storage.objects as restrictive for insert to authenticated,anon with check(bucket_id<>'portal-private');
create policy "Immutable portal files" on storage.objects as restrictive for update to authenticated,anon using(bucket_id<>'portal-private') with check(bucket_id<>'portal-private');
create policy "Retain portal files" on storage.objects as restrictive for delete to authenticated,anon using(bucket_id<>'portal-private');
create function public.can_submit_file(p_thread uuid) returns boolean language sql stable security definer set search_path='' as $$
 select case when p_thread is null then liveschool_internal.has_active_role(auth.uid(),array['teacher'])
 else liveschool_internal.messaging_member(p_thread,auth.uid()) end
$$;

create function public.thread_files(p_thread uuid,p_before timestamptz,p_before_id uuid)
returns table(id uuid,body text,created_at timestamptz,mine boolean,sender_name text,asset text)
language sql stable security definer set search_path='' as $$
 select h.*,f.name from public.messaging_thread_history(p_thread,p_before,p_before_id) h
 left join liveschool_internal.portal_files f on f.message_id=h.id order by h.created_at desc,h.id desc
$$;
create function public.qualification_files(p_admin boolean) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('key',f.name,'teacher',p.display_name,'approved',f.approved,'reason',f.reason)
 order by f.created_at desc),'[]'::jsonb) from liveschool_internal.portal_files f join public.profiles p on p.user_id=f.owner_id
 where f.message_id is null and case when p_admin then f.reviewed_at is null and liveschool_internal.has_active_role(auth.uid(),array['admin'])
 else f.owner_id=auth.uid() and liveschool_internal.has_active_role(auth.uid(),array['teacher']) end
$$;
create function public.verify_qualification(p_name text,p_approved boolean,p_reason text) returns boolean language plpgsql security definer set search_path='' as $$
begin
 update liveschool_internal.portal_files set reviewed_at=clock_timestamp(),reviewed_by=auth.uid(),approved=p_approved,reason=btrim(p_reason)
 where name=p_name and message_id is null and reviewed_at is null and owner_id<>auth.uid() and p_approved is not null
 and length(btrim(p_reason)) between 1 and 500 and liveschool_internal.has_active_role(auth.uid(),array['admin']);
 return found;
end $$;

revoke all on function liveschool_internal.provision_class_chat(),liveschool_internal.message_visible(uuid),liveschool_internal.portal_file_visible(text) from service_role;

revoke all on function public.can_submit_file(p_thread uuid) from public,anon,service_role;
grant execute on function public.can_submit_file(p_thread uuid) to authenticated;
revoke all on function public.thread_files(p_thread uuid, p_before timestamp with time zone, p_before_id uuid) from public,anon,service_role;
grant execute on function public.thread_files(p_thread uuid, p_before timestamp with time zone, p_before_id uuid) to authenticated;
revoke all on function public.qualification_files(p_admin boolean) from public,anon,service_role;
grant execute on function public.qualification_files(p_admin boolean) to authenticated;
revoke all on function public.verify_qualification(p_name text, p_approved boolean, p_reason text) from public,anon,service_role;
grant execute on function public.verify_qualification(p_name text, p_approved boolean, p_reason text) to authenticated;
do $verify$
begin
 if exists(with expected(n,s,r) as (values ('can_submit_file','public.can_submit_file(p_thread uuid) -> boolean','authenticated'),
('thread_files','public.thread_files(p_thread uuid, p_before timestamp with time zone, p_before_id uuid) -> TABLE(id uuid, body text, created_at timestamp with time zone, mine boolean, sender_name text, asset text)','authenticated'),
('qualification_files','public.qualification_files(p_admin boolean) -> jsonb','authenticated'),
('verify_qualification','public.verify_qualification(p_name text, p_approved boolean, p_reason text) -> boolean','authenticated'))
 select from expected e where not exists(select from pg_proc p where pronamespace='public'::regnamespace and p.proname=e.n
 and 'public.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||') -> '||pg_get_function_result(p.oid)=e.s
 and p.prosecdef and 'search_path=""'=any(p.proconfig)
 and not exists(select from unnest(array['anon','authenticated','service_role']) x where has_function_privilege(x,p.oid,'execute')<>(x=e.r))))
 then raise exception 'API contract mismatch';end if;
 
 if (select count(*) from public.chat_messages)<>12 or (select count(*) from public.chat_threads)<>7 or has_any_column_privilege('authenticated','public.chat_messages','insert') or has_any_column_privilege('authenticated','public.chat_messages','update') or has_table_privilege('authenticated','public.chat_messages','delete') or not exists(select from storage.buckets where id='portal-private' and not public) or (select count(*) from pg_policies where schemaname='storage' and tablename='objects' and permissive='RESTRICTIVE' and (qual like '%portal-private%' or with_check like '%portal-private%'))<5 then raise exception 'Chat scope mismatch'; end if;
end $verify$;
rollback;
select not exists(select from pg_proc where pronamespace='public'::regnamespace and proname in ('can_submit_file','thread_files','qualification_files','verify_qualification')) as rolled_back;
