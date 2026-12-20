begin;
set local lock_timeout='3s';

-- A disabled version replaces the active policy without deleting earlier decisions.
create table liveschool_internal.indicator_policies (
 revision bigint generated always as identity primary key,
 actor uuid not null references public.profiles(user_id),
 decided_at timestamptz not null default clock_timestamp(),
 attendance int not null check(attendance between 0 and 100),
 lessons int not null check(lessons between 0 and 100),
 minimum_coverage int not null check(minimum_coverage between 1 and 100),
 risk_below int not null check(risk_below between 0 and 100),
 enabled boolean not null,
 check(attendance+lessons=100)
);
alter table liveschool_internal.indicator_policies enable row level security;
revoke all on liveschool_internal.indicator_policies from public,anon,authenticated;
create function public.configure_student_indicator(p_revision bigint,p_attendance int,p_lessons int,p_coverage int,p_risk int,p_enabled boolean)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not coalesce(liveschool_internal.messaging_active(auth.uid(),array['admin']),false) then return false;end if;
 lock table liveschool_internal.indicator_policies in share row exclusive mode;
 if p_revision is distinct from (select coalesce(max(revision),0) from liveschool_internal.indicator_policies) then return false;end if;
 insert into liveschool_internal.indicator_policies(actor,attendance,lessons,minimum_coverage,risk_below,enabled)
 values(auth.uid(),p_attendance,p_lessons,p_coverage,p_risk,p_enabled);
 return true;
end $$;

create function public.student_indicator_policy(p_student uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select case when p_student is null and liveschool_internal.messaging_active(auth.uid(),array['admin'])
 or p.enabled and liveschool_internal.family_scope(auth.uid(),p_student)
 then to_jsonb(p)-'actor'-'decided_at' end
 from liveschool_internal.indicator_policies p order by revision desc limit 1
$$;

create table liveschool_internal.message_cases (
 id uuid primary key default gen_random_uuid(),
 message uuid not null references public.chat_messages(id) on delete restrict,
 reporter uuid not null references public.profiles(user_id),
 submitted timestamptz not null default clock_timestamp(),
 reason text not null check(length(trim(reason)) between 3 and 500),
 reviewed_by uuid references public.profiles(user_id),
 decision text check(length(trim(decision)) between 3 and 500),
 reviewed_at timestamptz,
 unique(message,reporter),
 check((reviewed_at is null)=(decision is null) and (reviewed_by is null)=(decision is null))
);
create table liveschool_internal.message_case_audit (
 id bigint generated always as identity primary key,
 complaint uuid not null references liveschool_internal.message_cases(id),
 reviewer uuid not null references public.profiles(user_id),
 purpose text not null check(length(trim(purpose)) between 3 and 500),
 recorded_at timestamptz not null default clock_timestamp(),
 final boolean not null
);
alter table liveschool_internal.message_cases enable row level security;
alter table liveschool_internal.message_case_audit enable row level security;
revoke all on liveschool_internal.message_cases,liveschool_internal.message_case_audit from public,anon,authenticated;

create function public.report_chat_message(p_message uuid,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not coalesce(liveschool_internal.messaging_active(auth.uid(),array['student']),false)
 or coalesce(length(trim(p_reason)),0) not between 3 and 500 then return false;end if;
 insert into liveschool_internal.message_cases(message,reporter,reason)
 select m.id,auth.uid(),trim(p_reason) from public.chat_messages m
 where m.id=p_message and m.sender_id<>auth.uid() and liveschool_internal.message_visible(m.id)
 and liveschool_internal.messaging_can_read(m.thread_id)
 on conflict(message,reporter) do nothing;
 return found;
end $$;

create function liveschool_internal.reviewable_message_cases()
returns setof liveschool_internal.message_cases language sql stable security definer set search_path='' as $$
 select c.* from liveschool_internal.message_cases c join public.chat_messages m on m.id=c.message
 join liveschool_internal.chat_reviewers r on r.actor=auth.uid()
 where liveschool_internal.messaging_active(auth.uid(),array['admin'])
 and auth.uid() not in (c.reporter,m.sender_id) and c.reviewed_at is null
 and not liveschool_internal.messaging_member(m.thread_id,auth.uid())
$$;
revoke all on function liveschool_internal.reviewable_message_cases() from public,anon,authenticated;
create function public.reported_message_queue() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb) from (
 select id,submitted from liveschool_internal.reviewable_message_cases() order by submitted,id limit 50) q
$$;
create function public.review_chat_report(p_case uuid,p_reason text,p_close boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c liveschool_internal.message_cases;
begin
 if p_close is null or coalesce(length(trim(p_reason)),0) not between 3 and 500 then return null; end if;
 perform 1 from liveschool_internal.chat_reviewers where actor=auth.uid() for share;
 if not found then return null;end if;
 select * into c from liveschool_internal.message_cases
 where id=p_case and reviewed_at is null and id in(select id from liveschool_internal.reviewable_message_cases()) for update;
 if not found then return null;end if;
 if p_close and not exists(select from liveschool_internal.message_case_audit where complaint=c.id and reviewer=auth.uid() and not final)
 then return null;end if;
 insert into liveschool_internal.message_case_audit(complaint,reviewer,purpose,final)
 values(c.id,auth.uid(),trim(p_reason),p_close);
 if p_close then
 update liveschool_internal.message_cases set reviewed_at=clock_timestamp(),reviewed_by=auth.uid(),decision=trim(p_reason) where id=c.id;
 return jsonb_build_object('closed',true);
 end if;
 return (select jsonb_build_object('body',m.body,'reason',c.reason,'message',m.id,'at',m.created_at,
 'file',exists(select from liveschool_internal.portal_files f where f.message_id=m.id)) from public.chat_messages m where m.id=c.message);
end $$;

revoke all on function public.report_chat_message(uuid,text),public.reported_message_queue(),public.review_chat_report(uuid,text,boolean),
 public.student_indicator_policy(uuid),public.configure_student_indicator(bigint,int,int,int,int,boolean) from public,anon;
grant execute on function public.report_chat_message(uuid,text),public.reported_message_queue(),public.review_chat_report(uuid,text,boolean),
 public.student_indicator_policy(uuid),public.configure_student_indicator(bigint,int,int,int,int,boolean) to authenticated;
notify pgrst,'reload schema';
commit;
