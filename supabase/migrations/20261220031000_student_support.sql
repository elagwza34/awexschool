begin;
set local lock_timeout='4s';
create table liveschool_internal.help_articles(
 id uuid primary key default gen_random_uuid(), title text not null check(length(title) between 3 and 120),
 body text not null check(length(body) between 5 and 6000),
 category text not null check(category in ('general','registration','enrollment','technical')),
 published boolean not null, updated_by uuid not null references public.profiles(user_id),
 updated_at timestamptz not null default clock_timestamp()
);
alter table liveschool_internal.help_articles enable row level security;
revoke all on liveschool_internal.help_articles from public,anon,authenticated;
create function public.student_help_articles() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'title',title,'body',body,'category',category,'published',published)
 order by updated_at desc),'[]'::jsonb) from liveschool_internal.help_articles
 where liveschool_internal.messaging_active(auth.uid(),array['admin']) or
 (published and liveschool_internal.messaging_active(auth.uid(),array['student']))
$$;
create function public.manage_help_article(p_id uuid,p_title text,p_body text,p_category text,p_publish boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare k uuid;
begin
 if not coalesce(liveschool_internal.messaging_active(auth.uid(),array['admin']),false) then raise insufficient_privilege;end if;
 if p_id is null then
 insert into liveschool_internal.help_articles(title,body,category,published,updated_by)
 values(trim(p_title),trim(p_body),p_category,p_publish,auth.uid()) returning id into k;
 else
 update liveschool_internal.help_articles set title=trim(p_title),body=trim(p_body),category=p_category,
 published=p_publish,updated_by=auth.uid(),updated_at=clock_timestamp() where id=p_id returning id into k;
 end if;
 return k;
end $$;

create function public.student_open_ticket(p_request uuid,p_title text,p_body text,p_category text)
returns uuid language plpgsql security definer set search_path='' as $$
declare k uuid;
begin
 if not coalesce(liveschool_internal.messaging_active(auth.uid(),array['student']),false) then raise insufficient_privilege;end if;
 perform pg_advisory_xact_lock(hashtextextended('student-ticket:'||auth.uid()::text,0));
 select id into k from public.support_requests where requester_id=auth.uid() and status<>'resolved'
 and service_category=p_category and lower(trim(title))=lower(trim(p_title)) and trim(details)=trim(p_body)
 order by created_at desc limit 1 for update;
 if found then return k;end if;
 return public.open_service_ticket(p_request,p_title,p_body,p_category);
end $$;

create function public.student_ticket_state(p_ticket uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('department',case when r.service_category='technical' then 'technical' else 'service' end,
 'withdrawn',exists(select from liveschool_internal.support_log l where l.ticket=r.id and l.event='student_withdrawal'),
 'closed',c.closed_at is not null,
 'eligible',r.status='new' and c.responded_at is null and c.closed_at is null and c.escalated_at is null
 and r.escalated_manager_id is null and c.waiting_since is null)
 from public.support_requests r join liveschool_internal.support_clock c on c.ticket=r.id
 where r.id=p_ticket and r.requester_id=auth.uid() and liveschool_internal.messaging_active(auth.uid(),array['student'])
 and r.service_category in ('general','technical','registration','enrollment')
$$;
create function public.withdraw_student_ticket(p_ticket uuid)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.support_requests r join liveschool_internal.support_clock c on c.ticket=r.id
 where r.id=p_ticket and r.requester_id=auth.uid() for update of r,c;
 if not found or not coalesce((public.student_ticket_state(p_ticket)->>'eligible')::boolean,false) then return false;end if;
 update public.support_requests set status='resolved' where id=p_ticket;
 update liveschool_internal.support_clock set closed_at=clock_timestamp() where ticket=p_ticket;
 insert into liveschool_internal.support_log(ticket,actor,event) values(p_ticket,auth.uid(),'student_withdrawal');
 return true;
end $$;
revoke all on function public.student_help_articles(),public.manage_help_article(uuid,text,text,text,boolean),
 public.student_open_ticket(uuid,text,text,text),public.student_ticket_state(uuid),public.withdraw_student_ticket(uuid) from public,anon;
grant execute on function public.student_help_articles(),public.manage_help_article(uuid,text,text,text,boolean),
 public.student_open_ticket(uuid,text,text,text),public.student_ticket_state(uuid),public.withdraw_student_ticket(uuid) to authenticated;
commit;
