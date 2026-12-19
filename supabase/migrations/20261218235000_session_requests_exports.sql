begin;
set local lock_timeout='4s';
create table liveschool_internal.teacher_exports(
 id uuid primary key default gen_random_uuid(),actor uuid not null,format text not null,
 group_id uuid,class_id uuid,start_date date,until_date date,created_at timestamptz not null default clock_timestamp());
alter table liveschool_internal.teacher_exports enable row level security;
revoke all on liveschool_internal.teacher_exports from public,anon,authenticated;
create trigger immutable_export before update or delete on liveschool_internal.teacher_exports for each row execute function finance.immutable();
create function public.teacher_export(p_format text,p_group uuid,p_class uuid,p_start date,p_until date)
returns jsonb language plpgsql security definer set search_path='' as $$
declare rows jsonb;
begin
 if p_format is null or p_format not in ('print','excel') or not coalesce(liveschool_internal.messaging_active(auth.uid(),array['teacher']),false) then return null; end if;
 if num_nonnulls(p_group,p_class,p_start,p_until)=0 then rows:=public.teacher_earning_entries();
 else rows:=public.teacher_service_report(p_group,p_class,p_start,p_until); end if;
 if rows is null or jsonb_array_length(rows)=0 then return null; end if;
 insert into liveschool_internal.teacher_exports(actor,format,group_id,class_id,start_date,until_date)
 values(auth.uid(),p_format,p_group,p_class,p_start,p_until);
 return rows;
end $$;

create table liveschool_internal.session_requests(
 id uuid primary key default gen_random_uuid(),session_id uuid not null references public.class_sessions,
 teacher uuid not null,kind text not null check(kind in ('cancel','change','absence','emergency')),
 reason text not null,scheduled timestamptz not null,created_at timestamptz not null default clock_timestamp(),
 decision text check(decision in ('cancel','reject','refer')),reviewer uuid,reply text,reviewed_at timestamptz);
create unique index one_pending_session_request on liveschool_internal.session_requests(session_id) where reviewed_at is null;
alter table liveschool_internal.session_requests enable row level security;
revoke all on liveschool_internal.session_requests from public,anon,authenticated;
create function public.request_session_change(p_session uuid,p_kind text,p_reason text) returns boolean language plpgsql security definer set search_path='' as $$
declare s public.class_sessions; k uuid;
begin
 select * into s from public.class_sessions where id=p_session and teacher_id=auth.uid() and status='scheduled'
 and ends_at>clock_timestamp() for update;
 if not found or not coalesce(liveschool_internal.messaging_active(auth.uid(),array['teacher']),false)
 or p_reason is null or length(trim(p_reason)) not between 1 and 500 or p_kind is null or p_kind not in ('cancel','change','absence','emergency')
 or (p_kind='absence' and s.starts_at<clock_timestamp()+interval '24 hours') then return false; end if;
 insert into liveschool_internal.session_requests(session_id,teacher,kind,reason,scheduled)
 values(s.id,s.teacher_id,p_kind,trim(p_reason),s.starts_at) on conflict do nothing returning id into k;
 if not found then return false; end if;
 insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
 select user_id,'schedule_request',k::text,k from public.account_roles where role_code='admin'
 and user_id<>auth.uid() and liveschool_internal.has_active_role(user_id,array['admin']) on conflict do nothing;
 return true;
end $$;
create function public.session_change_list(p_admin boolean) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'title',s.title,'name',p.display_name,'start',r.scheduled,
 'kind',r.kind,'reason',r.reason,'decision',r.decision,'reply',r.reply) order by r.created_at desc),'[]'::jsonb)
 from liveschool_internal.session_requests r join public.class_sessions s on s.id=r.session_id join public.profiles p on p.user_id=r.teacher
 where case when p_admin then r.reviewed_at is null and liveschool_internal.has_active_role(auth.uid(),array['admin'])
 else r.teacher=auth.uid() and liveschool_internal.messaging_active(auth.uid(),array['teacher']) end
$$;
create function public.review_session_request(p_request uuid,p_action text,p_reply text) returns boolean language plpgsql security definer set search_path='' as $$
declare r liveschool_internal.session_requests; s public.class_sessions;
begin
 if not coalesce(liveschool_internal.has_active_role(auth.uid(),array['admin']),false)
 or p_action is null or p_action not in ('cancel','reject','refer') or p_reply is null or length(trim(p_reply)) not between 1 and 500 then return false; end if;
 select * into r from liveschool_internal.session_requests where id=p_request and reviewed_at is null and teacher<>auth.uid() for update;
 if not found then return false; end if;
 if p_action='cancel' then
 select * into s from public.class_sessions where id=r.session_id and teacher_id=r.teacher and status='scheduled' and starts_at=r.scheduled and starts_at>clock_timestamp() for update;
 if not found then return false; end if;
 update public.class_sessions set status='cancelled' where id=s.id;
 insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
 select student_id,'schedule_cancelled',r.id::text,s.id from public.session_roster_entries where session_id=s.id on conflict do nothing;
 end if;
 update liveschool_internal.session_requests set decision=p_action,reply=trim(p_reply),reviewed_at=clock_timestamp(),reviewer=auth.uid() where id=r.id;
 insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id) values(r.teacher,'schedule_reply',r.id::text,r.id);
 return true;
end $$;
revoke all on function public.teacher_export(text,uuid,uuid,date,date),public.request_session_change(uuid,text,text),public.session_change_list(boolean),public.review_session_request(uuid,text,text) from public,anon;
grant execute on function public.teacher_export(text,uuid,uuid,date,date),public.request_session_change(uuid,text,text),public.session_change_list(boolean),public.review_session_request(uuid,text,text) to authenticated;
commit;
