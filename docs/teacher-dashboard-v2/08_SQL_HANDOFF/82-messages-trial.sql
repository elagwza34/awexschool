begin;
set local lock_timeout='3s';
set local statement_timeout='30s';

do $guard$ begin if not not exists(select from pg_proc where pronamespace='public'::regnamespace and proname in ('authorize_chat_review','chat_review_queue','review_held_message','my_message_held','open_held_file','attest_held_file','submit_portal_file')) then raise exception 'Unexpected existing RPC';end if;end $guard$;
set local lock_timeout='4s';
create table liveschool_internal.chat_reviewers(actor uuid primary key references public.profiles(user_id));
create table liveschool_internal.held_messages(
 id uuid primary key default gen_random_uuid(), sender uuid not null references public.profiles(user_id),
 thread uuid not null references public.chat_threads(id), token uuid not null, content text not null,
 created timestamptz not null default clock_timestamp(),attachment text unique,
 reviewer uuid references public.profiles(user_id), allowed boolean, reason text, decided timestamptz,
 unique(sender,thread,token)
);
create table liveschool_internal.chat_review_events(
 id bigint generated always as identity primary key, actor uuid not null, subject uuid not null,
 action text not null, reason text not null, occurred timestamptz not null default clock_timestamp()
);
alter table liveschool_internal.chat_reviewers enable row level security;
alter table liveschool_internal.held_messages enable row level security;
alter table liveschool_internal.chat_review_events enable row level security;
revoke all on liveschool_internal.chat_reviewers,liveschool_internal.held_messages,liveschool_internal.chat_review_events from public,anon,authenticated;
create trigger immutable_chat_review_events before update or delete on liveschool_internal.chat_review_events
for each row execute function finance.immutable();

create function public.authorize_chat_review(p_actor uuid,p_grant boolean,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if auth.uid()=p_actor or p_grant is null or coalesce(length(trim(p_reason)),0) not between 1 and 500
 or not coalesce(liveschool_internal.messaging_active(auth.uid(),array['admin']),false)
 or (p_grant and not coalesce(liveschool_internal.messaging_active(p_actor,array['admin']),false)) then raise insufficient_privilege; end if;
 if p_grant then insert into liveschool_internal.chat_reviewers values(p_actor) on conflict do nothing;
 else delete from liveschool_internal.chat_reviewers where actor=p_actor;end if;
 if not found then return false;end if;
 insert into liveschool_internal.chat_review_events(actor,subject,action,reason)
 values(auth.uid(),p_actor,case when p_grant then 'grant' else 'revoke' end,trim(p_reason));
 return true;
end $$;

create function liveschool_internal.dispatch_chat(actor uuid,p_thread uuid,message_id uuid)
returns uuid language plpgsql security definer set search_path='' as $$
begin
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
revoke all on function liveschool_internal.dispatch_chat(uuid,uuid,uuid) from public,anon,authenticated;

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
  select id into message_id from liveschool_internal.held_messages
    where sender=actor and token=p_request and thread=p_thread;
  if found then return message_id;end if;
  select id into message_id from public.chat_messages
    where thread_id=p_thread and sender_id=actor and client_request_id=p_request;
  if found then return message_id; end if;
  if (select count(*) from liveschool_internal.held_messages where sender=actor and created>clock_timestamp()-interval '1 minute') + (select count(*) from public.chat_messages where sender_id=actor and created_at>clock_timestamp()-interval '1 minute') >= 20 then
    raise exception 'messaging_rate_limit' using errcode = 'P0001';
  end if;

  if regexp_replace(translate(p_body,'٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹','01234567890123456789'),'[^0-9]','','g') ~ '[0-9]{7}'
    or p_body ~* '(https?://|www\.|wa\.me|t\.me|[[:alnum:]]+@[[:alnum:]]|واتساب|تليجرام)' then
    insert into liveschool_internal.held_messages(sender,thread,token,content)
    values(actor,p_thread,p_request,btrim(p_body)) returning id into message_id;
    return message_id;
  end if;
  insert into public.chat_messages(thread_id,sender_id,client_request_id,body,created_at)
  values(p_thread,actor,p_request,btrim(p_body),clock_timestamp()) returning id into message_id;
  return liveschool_internal.dispatch_chat(actor,p_thread,message_id);
end $$;
create or replace function public.submit_portal_file(p_thread uuid,p_request uuid,p_body text,p_name text) returns boolean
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
 if exists(select from liveschool_internal.held_messages where id=m) then
  update liveschool_internal.held_messages set attachment=p_name where id=m and sender=auth.uid() and allowed is null
  and (attachment is null or attachment=p_name) and content=btrim(p_body);
  return found;
 end if;
 else
 if split_part(p_name,'.',2) not in ('jpg','png','pdf') or exists(select from liveschool_internal.portal_files where owner_id=auth.uid() and message_id is null and reviewed_at is null) then return false; end if;
 end if;
 insert into liveschool_internal.portal_files(name,owner_id,message_id) values(p_name,auth.uid(),m);
 return true;
end $$;

create function public.chat_review_queue() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(q)),'[]') from (
 select h.id,h.created,h.attachment is not null as has_file from liveschool_internal.held_messages h
 join liveschool_internal.chat_reviewers r on r.actor=auth.uid()
 where liveschool_internal.messaging_active(auth.uid(),array['admin']) and h.sender<>auth.uid()
 and h.allowed is null and not liveschool_internal.messaging_member(h.thread,auth.uid())
 order by h.created,h.id limit 50) q
$$;
create function public.review_held_message(p_id uuid,p_reason text,p_allow boolean default null)
returns text language plpgsql security definer set search_path='' as $$
declare h liveschool_internal.held_messages;
begin
 if not coalesce(liveschool_internal.messaging_active(auth.uid(),array['admin']),false)
 or coalesce(length(trim(p_reason)),0) not between 1 and 500 then raise insufficient_privilege;end if;
 perform 1 from liveschool_internal.chat_reviewers where actor=auth.uid() for share;
 if not found then raise insufficient_privilege;end if;
 select * into h from liveschool_internal.held_messages where id=p_id for update;
 if not found or h.sender=auth.uid() or liveschool_internal.messaging_member(h.thread,auth.uid()) then raise insufficient_privilege;end if;
 if h.allowed is not null then return null;end if;
 insert into liveschool_internal.chat_review_events(actor,subject,action,reason)
 values(auth.uid(),h.id,case when p_allow is null then 'read' when p_allow then 'allow' else 'reject' end,trim(p_reason));
 if p_allow is null then return h.content;end if;
 if not exists(select from liveschool_internal.chat_review_events where subject=h.id and actor=auth.uid() and action='read')
 then raise insufficient_privilege;end if;
 if p_allow then
  if not coalesce(liveschool_internal.messaging_member(h.thread,h.sender),false)
    or h.attachment is not null then raise exception 'review_scope_or_file_required';end if;
  insert into public.chat_messages(id,thread_id,sender_id,client_request_id,body,created_at)
  values(h.id,h.thread,h.sender,h.token,h.content,clock_timestamp());
  perform liveschool_internal.dispatch_chat(h.sender,h.thread,h.id);
 end if;
 update liveschool_internal.held_messages set reviewer=auth.uid(),allowed=p_allow,reason=trim(p_reason),decided=clock_timestamp() where id=h.id;
 return 'saved';
end $$;
revoke all on function public.chat_review_queue(),public.authorize_chat_review(uuid,boolean,text),public.review_held_message(uuid,text,boolean) from public,anon;
grant execute on function public.chat_review_queue(),public.authorize_chat_review(uuid,boolean,text),public.review_held_message(uuid,text,boolean) to authenticated;
create function public.my_message_held(p_thread uuid,p_request uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from liveschool_internal.held_messages where sender=auth.uid() and thread=p_thread
 and token=p_request and allowed is not true and liveschool_internal.messaging_member(p_thread,auth.uid()))
$$;
revoke all on function public.my_message_held(uuid,uuid) from public,anon;
grant execute on function public.my_message_held(uuid,uuid) to authenticated;
create or replace function public.message_administration_queue()
returns table(id uuid, created_at timestamptz, status text)
language sql stable security definer set search_path = '' as $$
  select t.id,t.created_at,'unassigned'::text from public.chat_threads t
  where t.kind='administration' and not liveschool_internal.messaging_active(t.counterpart_id,array['admin'])
    and liveschool_internal.messaging_active(auth.uid(),array['admin'])
    and liveschool_internal.messaging_active(t.requester_id,array['student','teacher','parent'])
  order by t.created_at,t.id limit 100;
$$;

create or replace function public.assign_message_case(p_thread uuid,p_assignee uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(liveschool_internal.messaging_active(auth.uid(),array['admin']),false)
    or not coalesce(liveschool_internal.messaging_active(p_assignee,array['admin']),false) then
    raise exception 'messaging_denied' using errcode = '42501';
  end if;
  update public.chat_threads set counterpart_id=p_assignee
  where id=p_thread and kind='administration' and requester_id<>p_assignee
    and not liveschool_internal.messaging_active(counterpart_id,array['admin'])
    and liveschool_internal.messaging_active(requester_id,array['student','teacher','parent']);
  if not found then return false; end if;
  perform liveschool_internal.messaging_signal(p_assignee);
  return true;
end;
$$;

create or replace function public.messaging_case_assignees()
returns table(id uuid, name text)
language sql stable security definer set search_path = '' as $$
  select p.user_id,p.display_name from public.profiles p
  where liveschool_internal.messaging_active(auth.uid(),array['admin'])
    and liveschool_internal.messaging_active(p.user_id,array['admin'])
  order by p.display_name,p.user_id;
$$;
set local lock_timeout='4s';

create function public.open_held_file(p_id uuid,p_reason text)
returns text language plpgsql security definer set search_path='' as $$
declare h liveschool_internal.held_messages;
begin
 if not coalesce(liveschool_internal.messaging_active(auth.uid(),array['admin']),false)
    or coalesce(length(trim(p_reason)),0) not between 1 and 500 then raise insufficient_privilege;end if;
 perform 1 from liveschool_internal.chat_reviewers where actor=auth.uid() for share;
 if not found then raise insufficient_privilege;end if;
 select * into h from liveschool_internal.held_messages where id=p_id for share;
 if not found or h.attachment is null or h.allowed is not null or auth.uid()=h.sender
   or liveschool_internal.messaging_member(h.thread,auth.uid())
   or h.attachment<>h.sender::text||'/'||h.token::text||'.'||split_part(h.attachment,'.',2)
   or not exists(select from liveschool_internal.chat_review_events where subject=h.id and actor=auth.uid() and action='read')
 then raise insufficient_privilege; end if;
 insert into liveschool_internal.chat_review_events(actor,subject,action,reason)
 values(auth.uid(),p_id,'file_requested',trim(p_reason));
 return h.attachment;
end $$;

create function public.attest_held_file(p_id uuid,p_actor uuid,p_key text,p_digest text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not coalesce(p_digest ~ '^[a-f0-9]{64}$',false) or not coalesce(liveschool_internal.messaging_active(p_actor,array['admin']),false)
 then return false;end if;
 perform 1 from liveschool_internal.held_messages h join liveschool_internal.chat_reviewers r on r.actor=p_actor
 where h.id=p_id and h.allowed is null and h.attachment=p_key and h.sender<>p_actor
 and not liveschool_internal.messaging_member(h.thread,p_actor)
 and exists(select from liveschool_internal.chat_review_events where subject=p_id and actor=p_actor and action='file_requested')
 for share of h,r;
 if not found then return false;end if;
 insert into liveschool_internal.chat_review_events(actor,subject,action,reason) values(p_actor,p_id,'file_checked',p_digest);
 return true;
end $$;
revoke all on function public.open_held_file(uuid,text),public.attest_held_file(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.open_held_file(uuid,text) to authenticated;
grant execute on function public.attest_held_file(uuid,uuid,text,text) to service_role;

create or replace function public.review_held_message(p_id uuid,p_reason text,p_allow boolean default null)
returns text language plpgsql security definer set search_path='' as $$
declare h liveschool_internal.held_messages;
begin
 if not coalesce(liveschool_internal.messaging_active(auth.uid(),array['admin']),false)
 or coalesce(length(trim(p_reason)),0) not between 1 and 500 then raise insufficient_privilege;end if;
 perform 1 from liveschool_internal.chat_reviewers where actor=auth.uid() for share;
 if not found then raise insufficient_privilege;end if;
 select * into h from liveschool_internal.held_messages where id=p_id for update;
 if not found or h.sender=auth.uid() or liveschool_internal.messaging_member(h.thread,auth.uid()) then raise insufficient_privilege;end if;
 if h.allowed is not null then return null;end if;
 insert into liveschool_internal.chat_review_events(actor,subject,action,reason)
 values(auth.uid(),h.id,case when p_allow is null then 'read' when p_allow then 'allow' else 'reject' end,trim(p_reason));
 if p_allow is null then return h.content;end if;
 if not exists(select from liveschool_internal.chat_review_events where subject=h.id and actor=auth.uid() and action='read')
 then raise insufficient_privilege;end if;
 if p_allow then
  if not coalesce(liveschool_internal.messaging_member(h.thread,h.sender),false)
    or (h.attachment is not null and not exists(
      select from liveschool_internal.chat_review_events ev join storage.objects o
        on o.bucket_id='portal-private' and o.name=h.attachment
      where ev.actor=auth.uid() and ev.subject=h.id and ev.action='file_checked'))
    then raise exception 'review_scope_or_file_required';end if;
  insert into public.chat_messages(id,thread_id,sender_id,client_request_id,body,created_at)
  values(h.id,h.thread,h.sender,h.token,h.content,clock_timestamp());
  if h.attachment is not null then
    insert into liveschool_internal.portal_files(name,owner_id,message_id) values(h.attachment,h.sender,h.id);
  end if;
  perform liveschool_internal.dispatch_chat(h.sender,h.thread,h.id);
 end if;
 update liveschool_internal.held_messages set reviewer=auth.uid(),allowed=p_allow,reason=trim(p_reason),decided=clock_timestamp() where id=h.id;
 return 'saved';
end $$;
revoke all on function liveschool_internal.dispatch_chat(uuid,uuid,uuid) from service_role;
revoke all on liveschool_internal.chat_reviewers,liveschool_internal.held_messages,liveschool_internal.chat_review_events from public,anon,authenticated,service_role;
revoke all on function public.authorize_chat_review(p_actor uuid, p_grant boolean, p_reason text) from public,anon,service_role;
grant execute on function public.authorize_chat_review(p_actor uuid, p_grant boolean, p_reason text) to authenticated;
revoke all on function public.chat_review_queue() from public,anon,service_role;
grant execute on function public.chat_review_queue() to authenticated;
revoke all on function public.review_held_message(p_id uuid, p_reason text, p_allow boolean) from public,anon,service_role;
grant execute on function public.review_held_message(p_id uuid, p_reason text, p_allow boolean) to authenticated;
revoke all on function public.my_message_held(p_thread uuid, p_request uuid) from public,anon,service_role;
grant execute on function public.my_message_held(p_thread uuid, p_request uuid) to authenticated;
revoke all on function public.open_held_file(p_id uuid, p_reason text) from public,anon,service_role;
grant execute on function public.open_held_file(p_id uuid, p_reason text) to authenticated;
revoke all on function public.attest_held_file(p_id uuid, p_actor uuid, p_key text, p_digest text) from public,anon,authenticated;
grant execute on function public.attest_held_file(p_id uuid, p_actor uuid, p_key text, p_digest text) to service_role;
revoke all on function public.submit_portal_file(p_thread uuid, p_request uuid, p_body text, p_name text) from public,anon,service_role;
grant execute on function public.submit_portal_file(p_thread uuid, p_request uuid, p_body text, p_name text) to authenticated;
do $verify$
begin
 if exists(with expected(n,s,r) as (values ('authorize_chat_review','public.authorize_chat_review(p_actor uuid, p_grant boolean, p_reason text) -> boolean','authenticated'),
('chat_review_queue','public.chat_review_queue() -> jsonb','authenticated'),
('review_held_message','public.review_held_message(p_id uuid, p_reason text, p_allow boolean) -> text','authenticated'),
('my_message_held','public.my_message_held(p_thread uuid, p_request uuid) -> boolean','authenticated'),
('open_held_file','public.open_held_file(p_id uuid, p_reason text) -> text','authenticated'),
('attest_held_file','public.attest_held_file(p_id uuid, p_actor uuid, p_key text, p_digest text) -> boolean','service_role'),
('submit_portal_file','public.submit_portal_file(p_thread uuid, p_request uuid, p_body text, p_name text) -> boolean','authenticated'))
 select from expected e where not exists(select from pg_proc p where pronamespace='public'::regnamespace and p.proname=e.n
 and 'public.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||') -> '||pg_get_function_result(p.oid)=e.s
 and p.prosecdef and 'search_path=""'=any(p.proconfig)
 and not exists(select from unnest(array['anon','authenticated','service_role']) x where has_function_privilege(x,p.oid,'execute')<>(x=e.r))))
 then raise exception 'API contract mismatch';end if;
 if exists(select from unnest(array['liveschool_internal.chat_reviewers'::regclass,'liveschool_internal.held_messages'::regclass,'liveschool_internal.chat_review_events'::regclass]) t cross join unnest(array['authenticated','service_role','anon']) r where not (select relrowsecurity from pg_class where oid=t) or has_table_privilege(r,t,'select,insert,update,delete,truncate,references,trigger,maintain')) then raise exception 'Private table grant or RLS mismatch';end if;
 if (select count(*) from public.chat_messages)<>12 or (select count(*) from public.chat_threads)<>7 or has_any_column_privilege('authenticated','public.chat_messages','insert') or has_any_column_privilege('authenticated','public.chat_messages','update') or has_table_privilege('authenticated','public.chat_messages','delete') or not exists(select from storage.buckets where id='portal-private' and not public) or (select count(*) from pg_policies where schemaname='storage' and tablename='objects' and permissive='RESTRICTIVE' and (qual like '%portal-private%' or with_check like '%portal-private%'))<5 then raise exception 'Chat scope mismatch'; end if;
end $verify$;
rollback;
select not exists(select from pg_proc where pronamespace='public'::regnamespace and proname in ('authorize_chat_review','chat_review_queue','review_held_message','my_message_held','open_held_file','attest_held_file','submit_portal_file')) as rolled_back;
