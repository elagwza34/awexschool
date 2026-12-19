begin;
set local lock_timeout='4s';
create unique index one_ticket_alert on liveschool_internal.support_log(ticket,event)
 where event in ('warning_response','warning_solution','level2');

create function public.configure_service_levels(p_category text,p_warn int,p_next int,p_recipient uuid)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not coalesce(liveschool_internal.messaging_active(auth.uid(),array['admin']),false) then raise insufficient_privilege;end if;
 if not coalesce(liveschool_internal.messaging_active(p_recipient,array['admin']),false)
 or coalesce(p_warn,0)<1 or coalesce(p_next,0) not between 1 and 525600 then return false;end if;
 update liveschool_internal.support_policy set changed_by=auth.uid(),
  calendar=calendar||jsonb_build_object('warn',p_warn,'next',p_next,'recipient',p_recipient)
 where category=p_category and p_warn<(calendar->>'first')::int;
 if not found then return false;end if;
 insert into liveschool_internal.support_log(actor,event,info)
 values(auth.uid(),'levels',jsonb_build_array(p_category,p_warn,p_next,p_recipient));
 return true;
end $$;

create function liveschool_internal.service_remaining(t timestamptz,due timestamptz,plan jsonb)
returns interval language plpgsql stable set search_path='' as $$
declare a timestamptz;b timestamptz;d date;left_time interval:=interval '0';
begin
 if plan->>'priority'='urgent' then left_time:=due-t;
 else
 d:=(t at time zone 'Africa/Cairo')::date;
 while d<=(due at time zone 'Africa/Cairo')::date loop
  if (plan->'days') @> jsonb_build_array(extract(isodow from d)::int) and not (plan->'holidays') ? to_char(d,'YYYY-MM-DD') then
    a:=greatest(t,(d+(plan->>'opens')::time) at time zone 'Africa/Cairo');
    b:=least(due,(d+(plan->>'closes')::time) at time zone 'Africa/Cairo');
    if b>a then left_time:=left_time+(b-a);end if;
  end if;
  d:=d+1;
 end loop;
 end if;
 return left_time;
end $$;
create function public.review_service_assignment(p_ticket uuid,p_staff uuid,p_priority text,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare r public.support_requests; c liveschool_internal.support_clock; stamp timestamptz; plan jsonb; first_due timestamptz; finish_due timestamptz;
begin
 if not liveschool_internal.messaging_active(auth.uid(),array['admin']) or p_priority is null or p_priority not in ('standard','urgent') then return false; end if;
 select * into r from public.support_requests where id=p_ticket and status<>'resolved' and requester_id<>p_staff for update;
 if not found or not liveschool_internal.messaging_active(p_staff,array[case when r.service_category='technical' then 'support' else 'customer_service' end]) then return false; end if;
 if coalesce(length(trim(p_reason)),0) not between 1 and 500 or exists(select from liveschool_internal.operational_requests o
    where o.resource=p_ticket and o.kind='complaint' and p_staff=any(o.excluded_staff)) then return false;end if;
 select * into c from liveschool_internal.support_clock where ticket=p_ticket for update;
 if not found or c.closed_at is not null then return false;end if;
 stamp:=clock_timestamp();
 plan:=c.calendar||jsonb_build_object('priority',p_priority);
 first_due:=c.response_due; finish_due:=c.solution_due;
 if c.priority<>p_priority and c.calendar is not null then
  if c.responded_at is null and c.response_due>stamp then
   first_due:=liveschool_internal.service_due(stamp,liveschool_internal.service_remaining(stamp,c.response_due,c.calendar),plan);
  end if;
  if c.solution_due>stamp then
   finish_due:=liveschool_internal.service_due(stamp,liveschool_internal.service_remaining(stamp,c.solution_due,c.calendar),plan);
  end if;
 end if;
 update liveschool_internal.support_clock set priority=p_priority,calendar=plan,response_due=first_due,solution_due=finish_due,
  escalate_at=case when c.calendar is null or c.escalate_at<=stamp then c.escalate_at when c.responded_at is null then first_due else finish_due end
 where ticket=p_ticket;
 if not found then return false; end if;
 update public.support_requests set assigned_staff_id=p_staff where id=p_ticket;
 insert into liveschool_internal.support_log(ticket,actor,event,info) values(p_ticket,auth.uid(),'assignment',jsonb_build_array(r.assigned_staff_id,p_staff,c.priority,p_priority,trim(p_reason),c.escalate_at));
 insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
 values(p_staff,'support_reply','assignment:'||gen_random_uuid(),p_ticket);
 return true;
end $$;
revoke all on function public.change_service_assignment(uuid,uuid,text),public.review_service_assignment(uuid,uuid,text,text),
 public.configure_service_levels(text,int,int,uuid),liveschool_internal.service_remaining(timestamptz,timestamptz,jsonb)
 from public,anon,authenticated;
grant execute on function public.review_service_assignment(uuid,uuid,text,text),public.configure_service_levels(text,int,int,uuid) to authenticated;

create or replace function public.run_service_deadlines() returns int language plpgsql security definer set search_path='' as $$
declare row_data record; manager uuid; n int:=0;
begin
 for row_data in select r.id,r.status,r.requester_id,r.assigned_staff_id from public.support_requests r
 join liveschool_internal.support_clock c on c.ticket=r.id
 where c.closed_at is null and ((r.status='resolved' and c.close_at<=now() and not exists(select from liveschool_internal.operational_requests o where o.kind='complaint' and o.resource=r.id)) or
 (r.status<>'resolved' and r.escalated_manager_id is null and c.escalated_at is null and c.escalate_at<=now()))
 order by coalesce(c.close_at,c.escalate_at),r.id limit 100 for update of r,c skip locked loop
 if row_data.status='resolved' then
 update liveschool_internal.support_clock set closed_at=clock_timestamp() where ticket=row_data.id;
 insert into liveschool_internal.support_log(ticket,event) values(row_data.id,'timeout');
 else
 select user_id into manager from public.account_roles where role_code='manager' and user_id<>row_data.requester_id
 and not exists(select from liveschool_internal.operational_requests o where o.kind='complaint' and o.resource=row_data.id and user_id=any(o.excluded_staff)) and user_id is distinct from row_data.assigned_staff_id and liveschool_internal.messaging_active(user_id,array['manager'])
 order by user_id limit 1;
 if not found then continue; end if;
 update public.support_requests set escalated_manager_id=manager where id=row_data.id;
 update liveschool_internal.support_clock set escalated_at=clock_timestamp() where ticket=row_data.id;
 insert into liveschool_internal.support_log(ticket,event,info) values(row_data.id,'escalated',to_jsonb(manager));
 insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
 values(manager,'support_reply','sla:'||row_data.id,row_data.id) on conflict do nothing;
 end if;
 n:=n+1;
 end loop;
 for row_data in
   select r.id,r.assigned_staff_id,r.requester_id,c.calendar,c.escalated_at,c.responded_at,
    case when c.escalated_at is null then 'warning' else 'level2' end tier
   from public.support_requests r join liveschool_internal.support_clock c on c.ticket=r.id
   where r.status<>'resolved' and c.closed_at is null and c.waiting_since is null and c.calendar ? 'next'
    and not exists(select from liveschool_internal.operational_requests o where o.kind='complaint' and o.resource=r.id)
    and ((c.escalated_at is null and c.escalate_at>now() and r.assigned_staff_id is not null
      and liveschool_internal.service_due(now(),make_interval(mins=>(c.calendar->>'warn')::int),c.calendar)>=c.escalate_at)
     or (c.escalated_at is not null and liveschool_internal.service_due(c.escalated_at,make_interval(mins=>(c.calendar->>'next')::int),c.calendar)<=now()))
    and not exists(select from liveschool_internal.support_log l where l.ticket=r.id and l.event=
      case when c.escalated_at is not null then 'level2' when c.responded_at is null then 'warning_response' else 'warning_solution' end)
   order by c.escalate_at,r.id limit 100 for update of r,c skip locked
 loop
   if row_data.tier='warning' then
     manager:=row_data.assigned_staff_id;
     if not coalesce(liveschool_internal.messaging_active(manager,array['support','customer_service']),false) then continue;end if;
     row_data.tier:=case when row_data.responded_at is null then 'warning_response' else 'warning_solution' end;
   else
     manager:=(row_data.calendar->>'recipient')::uuid;
     if not coalesce(liveschool_internal.messaging_active(manager,array['admin']),false) then continue;end if;
   end if;
   if manager=row_data.requester_id then continue;end if;
   insert into liveschool_internal.support_log(ticket,event,info) values(row_data.id,row_data.tier,to_jsonb(manager));
   insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
    values(manager,'support_reply','sla:'||row_data.tier||':'||row_data.id,row_data.id) on conflict do nothing;
   n:=n+1;
 end loop;
 return n;
end $$;
commit;
