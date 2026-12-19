begin;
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
commit;
