begin;
set local lock_timeout='4s';
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('portal-private','portal-private',false,10485760,array['application/pdf','image/png','image/jpeg','audio/ogg','audio/webm']);
create table liveschool_internal.portal_files(
 name text primary key, owner_id uuid not null references public.profiles(user_id),
 message_id uuid unique references public.chat_messages, created_at timestamptz not null default clock_timestamp(),
 reviewed_by uuid,approved boolean, reason text, reviewed_at timestamptz);
alter table liveschool_internal.portal_files enable row level security;
revoke all on liveschool_internal.portal_files from public,anon,authenticated;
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
create function public.submit_portal_file(p_thread uuid,p_request uuid,p_body text,p_name text) returns boolean
language plpgsql security definer set search_path='' as $$
declare m uuid;
begin
 if public.can_submit_file(p_thread) is not true or auth.uid() is null or p_request is null or p_name is null
 or p_name<>auth.uid()::text||'/'||p_request::text||'.'||split_part(p_name,'.',2)
 or split_part(p_name,'.',2) not in ('jpg','png','pdf','ogg','webm')
 or not exists(select from storage.objects where bucket_id='portal-private' and name=p_name) then return false; end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text||':message',0));
 if p_thread is not null then
 if exists(select from public.chat_messages where sender_id=auth.uid() and client_request_id=p_request) then
 return exists(select from liveschool_internal.portal_files f join public.chat_messages c on c.id=f.message_id where f.name=p_name and c.thread_id=p_thread and c.body=btrim(p_body)); end if;
 m:=public.send_message(p_thread,p_request,p_body);
 if m is null then return false; end if;
 else
 if split_part(p_name,'.',2) not in ('jpg','png','pdf') or exists(select from liveschool_internal.portal_files where owner_id=auth.uid() and message_id is null and reviewed_at is null) then return false; end if;
 end if;
 insert into liveschool_internal.portal_files(name,owner_id,message_id) values(p_name,auth.uid(),m);
 return true;
end $$;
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
revoke all on function public.can_submit_file(uuid),public.submit_portal_file(uuid,uuid,text,text),public.thread_files(uuid,timestamptz,uuid),public.qualification_files(boolean),public.verify_qualification(text,boolean,text) from public,anon;
grant execute on function public.can_submit_file(uuid),public.submit_portal_file(uuid,uuid,text,text),public.thread_files(uuid,timestamptz,uuid),public.qualification_files(boolean),public.verify_qualification(text,boolean,text) to authenticated;
commit;
