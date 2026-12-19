begin;
set local lock_timeout='4s';
alter table liveschool_internal.support_policy add calendar jsonb;
alter table liveschool_internal.support_clock add calendar jsonb, add response_due timestamptz,
 add solution_due timestamptz, add responded_at timestamptz, add waiting_since timestamptz,
 add remaining interval;

create function liveschool_internal.service_due(p_start timestamptz,p_budget interval,p_plan jsonb)
returns timestamptz language plpgsql stable set search_path='' as $$
declare d date:=(p_start at time zone 'Africa/Cairo')::date; a timestamptz; b timestamptz;
begin
 if p_budget<=interval '0' then return p_start;end if;
 if p_plan->>'priority'='urgent' then return p_start+p_budget;end if;
 if jsonb_array_length(p_plan->'days') is null or jsonb_array_length(p_plan->'days')=0 then raise exception 'invalid_calendar'; end if;
 loop
   if (p_plan->'days') @> jsonb_build_array(extract(isodow from d)::int)
    and not (p_plan->'holidays') ? to_char(d,'YYYY-MM-DD') then
    a:=greatest(p_start,(d+(p_plan->>'opens')::time) at time zone 'Africa/Cairo');
    b:=(d+(p_plan->>'closes')::time) at time zone 'Africa/Cairo';
    if b>a then
     if p_budget<=b-a then return a+p_budget;end if;
     p_budget:=p_budget-(b-a);
    end if;
   end if;
   d:=d+1;
 end loop;
end $$;

create function public.configure_calendar(p_category text,p_first int,p_solution int,p_days int[],
 p_opens time,p_closes time,p_holidays date[]) returns boolean
language plpgsql security definer set search_path='' as $$
declare plan jsonb;
begin
 if not coalesce(liveschool_internal.messaging_active(auth.uid(),array['admin']),false) then raise insufficient_privilege;end if;
 if coalesce(p_first,0)<=0 or p_solution is null or p_solution<p_first or p_solution>525600
 or p_opens is null or p_closes is null or p_closes-p_opens<interval '1 minute'
 or coalesce(cardinality(p_days),0)=0 or exists(select from unnest(p_days) n where n is null or n not between 1 and 7)
 or exists(select from unnest(p_holidays) h where not isfinite(h) or h is null)
 then return false;end if;
 plan:=jsonb_build_object('first',p_first,'solution',p_solution,'days',p_days,'opens',p_opens,'closes',p_closes,'holidays',coalesce(p_holidays,'{}'));
 update liveschool_internal.support_policy set calendar=plan,changed_by=auth.uid() where category=p_category;
 if not found then return false;end if;
 insert into liveschool_internal.support_log(actor,event,info) values(auth.uid(),'calendar',jsonb_build_array(p_category,plan));
 return true;
end $$;

create function liveschool_internal.snapshot_service_clock() returns trigger language plpgsql security definer set search_path='' as $$
declare opened timestamptz;
begin
 select p.calendar,r.created_at into new.calendar,opened from public.support_requests r
 join liveschool_internal.support_policy p on p.category=r.service_category where r.id=new.ticket;
 if new.calendar is null then return new;end if;
 new.calendar:=new.calendar||jsonb_build_object('priority',new.priority);
 new.response_due:=liveschool_internal.service_due(opened,make_interval(mins=>(new.calendar->>'first')::int),new.calendar);
 new.solution_due:=liveschool_internal.service_due(opened,make_interval(mins=>(new.calendar->>'solution')::int),new.calendar);
 new.escalate_at:=new.response_due;
 return new;
end $$;
create trigger snapshot_service_clock before insert on liveschool_internal.support_clock
for each row execute function liveschool_internal.snapshot_service_clock();

create function public.await_requester(p_ticket uuid,p_reason text) returns boolean language plpgsql security definer set search_path='' as $$
declare r public.support_requests; c liveschool_internal.support_clock; t timestamptz:=clock_timestamp();
 d date; a timestamptz; b timestamptz; left_time interval:=interval '0';
begin
 select * into r from public.support_requests where id=p_ticket and status<>'resolved' for update;
 if not found or not coalesce(liveschool_internal.messaging_ticket(p_ticket,auth.uid()),false)
 or auth.uid() is distinct from r.assigned_staff_id or r.requester_id=auth.uid()
 or coalesce(length(trim(p_reason)),0) not between 1 and 500 then return false;end if;
 select * into c from liveschool_internal.support_clock where ticket=p_ticket for update;
 if c.solution_due is null or c.waiting_since is not null or c.solution_due<=t or c.responded_at is null or c.closed_at is not null then return false;end if;
 if c.calendar->>'priority'='urgent' then left_time:=c.solution_due-t;
 else
 d:=(t at time zone 'Africa/Cairo')::date;
 while d<=(c.solution_due at time zone 'Africa/Cairo')::date loop
  if (c.calendar->'days') @> jsonb_build_array(extract(isodow from d)::int) and not (c.calendar->'holidays') ? to_char(d,'YYYY-MM-DD') then
    a:=greatest(t,(d+(c.calendar->>'opens')::time) at time zone 'Africa/Cairo');
    b:=least(c.solution_due,(d+(c.calendar->>'closes')::time) at time zone 'Africa/Cairo');
    if b>a then left_time:=left_time+(b-a);end if;
  end if;
  d:=d+1;
 end loop;
 end if;
 update liveschool_internal.support_clock set waiting_since=t,remaining=left_time,solution_due=null,escalate_at=null where ticket=p_ticket;
 insert into liveschool_internal.support_log(ticket,actor,event,info) values(p_ticket,auth.uid(),'waiting_requester',to_jsonb(trim(p_reason)));
 return true;
end $$;

create function liveschool_internal.service_reply_clock() returns trigger language plpgsql security definer set search_path='' as $$
declare r public.support_requests; c liveschool_internal.support_clock;t timestamptz:=clock_timestamp();due timestamptz;
begin
 if new.author_id is distinct from auth.uid() or not coalesce(liveschool_internal.messaging_ticket(new.request_id,auth.uid()),false)
 then return new;end if;
 select * into r from public.support_requests where id=new.request_id and status<>'resolved' for update;
 if not found then return new;end if;
 select * into c from liveschool_internal.support_clock where ticket=r.id for update;
 if c.calendar is null then return new;end if;
 if r.requester_id=new.author_id and c.waiting_since is not null then
  due:=liveschool_internal.service_due(t,c.remaining,c.calendar);
  update liveschool_internal.support_clock set waiting_since=null,remaining=null,solution_due=due,escalate_at=due where ticket=r.id;
  insert into liveschool_internal.support_log(ticket,actor,event,info) values(r.id,auth.uid(),'requester_replied',to_jsonb(due));
 elsif r.assigned_staff_id=new.author_id and r.requester_id<>new.author_id and c.responded_at is null then
  update liveschool_internal.support_clock set responded_at=t,escalate_at=case when response_due<=t then response_due else solution_due end where ticket=r.id;
  insert into liveschool_internal.support_log(ticket,actor,event,info) values(r.id,auth.uid(),'first_response',to_jsonb(t));
 end if;
 return new;
end $$;
create trigger service_reply_clock after insert on public.support_replies for each row execute function liveschool_internal.service_reply_clock();

create or replace function public.service_queue_controls() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
 'rules',(select jsonb_agg(jsonb_build_object('category',category,'calendar',calendar,'hours',hours,'closure',closure,'priority',priority)) from liveschool_internal.support_policy),
 'staff',(select jsonb_agg(jsonb_build_object('id',r.user_id,'name',p.display_name,'role',r.role_code))
 from public.account_roles r join public.profiles p on p.user_id=r.user_id
 where role_code in ('customer_service','support') and liveschool_internal.messaging_active(r.user_id,array[r.role_code])),
 'tickets',(select jsonb_agg(to_jsonb(q)) from (select r.id,r.title,r.service_category,r.assigned_staff_id,c.priority,c.escalate_at,c.response_due,c.solution_due,c.responded_at,c.waiting_since
 from public.support_requests r join liveschool_internal.support_clock c on c.ticket=r.id
 where r.status<>'resolved' order by (priority='urgent') desc,c.escalate_at,r.created_at limit 100) q))
 where liveschool_internal.messaging_active(auth.uid(),array['admin'])
$$;

revoke all on function liveschool_internal.service_due(timestamptz,interval,jsonb),liveschool_internal.snapshot_service_clock(),
 liveschool_internal.service_reply_clock(),public.await_requester(uuid,text),public.configure_calendar(text,int,int,int[],time,time,date[]) from public,anon,authenticated;
grant execute on function public.await_requester(uuid,text),public.configure_calendar(text,int,int,int[],time,time,date[]) to authenticated;
commit;
