begin;
set local lock_timeout='3s';
set local statement_timeout='30s';

do $guard$ begin if not not exists(select from pg_proc where pronamespace='public'::regnamespace and proname in ('await_requester','configure_calendar','configure_service','configure_service_levels','open_service_ticket','resolution_available','respond_resolution','review_service_assignment','run_service_deadlines','service_queue_controls')) then raise exception 'Unexpected existing RPC';end if;end $guard$;
set local lock_timeout='5s';
create table liveschool_internal.support_policy(
category text primary key check(category in ('general','technical','registration','enrollment')),
hours int not null check(hours>0), closure int not null check(closure>0),
priority text not null check(priority in ('standard','urgent')), changed_by uuid not null);
create table liveschool_internal.support_clock(
ticket uuid primary key references public.support_requests(id), priority text not null check(priority in ('standard','urgent')),
escalate_at timestamptz, close_at timestamptz, closed_at timestamptz, escalated_at timestamptz,
rating int check(rating between 1 and 5), closure_hours int);
create index support_deadlines on liveschool_internal.support_clock(escalate_at) where closed_at is null and escalated_at is null;
create index support_closure on liveschool_internal.support_clock(close_at) where closed_at is null;
create table liveschool_internal.support_log(
id bigint generated always as identity primary key, ticket uuid, actor uuid, event text not null,
info jsonb, logged_at timestamptz not null default clock_timestamp());
alter table liveschool_internal.support_policy enable row level security;
alter table liveschool_internal.support_clock enable row level security;
alter table liveschool_internal.support_log enable row level security;
revoke all on liveschool_internal.support_policy,liveschool_internal.support_clock,liveschool_internal.support_log from public,anon,authenticated;

create function public.configure_service(p_category text,p_hours int,p_closure int,p_priority text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
if not liveschool_internal.messaging_active(auth.uid(),array['admin']) then return false; end if;
insert into liveschool_internal.support_policy values(p_category,p_hours,p_closure,p_priority,auth.uid())
on conflict(category) do update set hours=excluded.hours,closure=excluded.closure,
priority=excluded.priority,changed_by=excluded.changed_by;
insert into liveschool_internal.support_log(actor,event,info) values(auth.uid(),'policy',jsonb_build_array(p_category,p_hours,p_closure,p_priority));
return true;
end $$;
create function public.open_service_ticket(p_request uuid,p_title text,p_body text,p_category text)
returns uuid language plpgsql security definer set search_path='' as $$
declare k uuid; staff uuid; rule liveschool_internal.support_policy; role_name text;
begin
if p_category is null or p_category not in ('general','registration','enrollment','technical') then return null; end if;
k:=public.messaging_open_ticket(p_request,p_title,p_body);
if k is null then return null; end if;
perform 1 from public.support_requests where id=k and requester_id=auth.uid() and title=trim(p_title) and details=trim(p_body) for update;
if not found then return null; end if;
if exists(select from liveschool_internal.support_clock where ticket=k) then
return (select id from public.support_requests where id=k and service_category=p_category);
end if;
if exists(select from public.support_requests where id=k and (status<>'new' or assigned_staff_id is not null or escalated_manager_id is not null)) then return null; end if;
role_name:=case when p_category='technical' then 'support' else 'customer_service' end;
perform pg_advisory_xact_lock(hashtextextended('route:'||role_name,0));
select r.user_id into staff from public.account_roles r where r.role_code=role_name and r.user_id<>auth.uid()
and liveschool_internal.messaging_active(r.user_id,array[role_name])
order by (select count(*) from public.support_requests where assigned_staff_id=r.user_id and status<>'resolved'),r.user_id limit 1;
select * into rule from liveschool_internal.support_policy where category=p_category;
update public.support_requests set service_category=p_category,assigned_staff_id=staff where id=k;
insert into liveschool_internal.support_clock(ticket,priority,escalate_at,closure_hours)
values(k,coalesce(rule.priority,'standard'),now()+make_interval(hours=>rule.hours),rule.closure);
insert into liveschool_internal.support_log(ticket,actor,event,info) values(k,auth.uid(),'route',to_jsonb(staff));
if staff is not null then
insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id) values(staff,'support_reply','route:'||k,k) on conflict do nothing;
end if;
return k;
end $$;
create function liveschool_internal.track_resolution() returns trigger language plpgsql security definer set search_path='' as $$
begin
if new.status='resolved' and old.status is distinct from new.status then
update liveschool_internal.support_clock set close_at=clock_timestamp()+make_interval(hours=>closure_hours) where ticket=new.id;
if found then
insert into liveschool_internal.support_log(ticket,actor,event) values(new.id,auth.uid(),'resolved');
insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
values(new.requester_id,'support_reply','resolved:'||gen_random_uuid(),new.id);
end if;
end if;
return new;
end $$;
revoke all on function liveschool_internal.track_resolution() from public,anon,authenticated;
create trigger resolution_clock after update of status on public.support_requests for each row execute function liveschool_internal.track_resolution();
create function public.respond_resolution(p_ticket uuid,p_confirm boolean,p_rating int default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare c liveschool_internal.support_clock; r public.support_requests;
begin
if p_confirm is null or not liveschool_internal.messaging_active(auth.uid()) or p_rating not between 1 and 5 then return false; end if;
select * into r from public.support_requests where id=p_ticket and requester_id=auth.uid() and status='resolved' for update;
if not found then return false; end if;
select * into c from liveschool_internal.support_clock where ticket=p_ticket and closed_at is null for update;
if not found or c.close_at<=clock_timestamp() then return false; end if;
if p_confirm then
update liveschool_internal.support_clock set closed_at=clock_timestamp(),rating=p_rating where ticket=p_ticket;
else
update public.support_requests set status='in-progress' where id=p_ticket;
update liveschool_internal.support_clock set close_at=null,
escalate_at=now()+(select make_interval(hours=>hours) from liveschool_internal.support_policy where category=r.service_category)
where ticket=p_ticket;
insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
select id,'support_reply','reopen:'||gen_random_uuid(),p_ticket from unnest(array[r.assigned_staff_id,r.escalated_manager_id]) id where id is not null;
end if;
insert into liveschool_internal.support_log(ticket,actor,event) values(p_ticket,auth.uid(),case when p_confirm then 'confirmed' else 'reopened' end);
return true;
end $$;
create function public.resolution_available(p_ticket uuid) returns boolean language sql stable security definer set search_path='' as $$
select exists(select from public.support_requests r join liveschool_internal.support_clock c on c.ticket=r.id
where r.id=p_ticket and r.requester_id=auth.uid() and liveschool_internal.messaging_active(auth.uid())
and r.status='resolved' and c.closed_at is null and (c.close_at is null or c.close_at>now()))
$$;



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
revoke all on function public.review_service_assignment(uuid,uuid,text,text),
public.configure_service_levels(text,int,int,uuid),liveschool_internal.service_remaining(timestamptz,timestamptz,jsonb)
from public,anon,authenticated;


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
revoke all on sequence liveschool_internal.support_log_id_seq from public,anon,authenticated,service_role;
revoke all on function liveschool_internal.service_due(timestamptz,interval,jsonb),liveschool_internal.snapshot_service_clock(),liveschool_internal.service_reply_clock(),liveschool_internal.track_resolution(),liveschool_internal.service_remaining(timestamptz,timestamptz,jsonb) from service_role;
revoke all on liveschool_internal.support_clock,liveschool_internal.support_policy,liveschool_internal.support_log from public,anon,authenticated,service_role;
revoke all on function public.await_requester(p_ticket uuid, p_reason text) from public,anon,service_role;
grant execute on function public.await_requester(p_ticket uuid, p_reason text) to authenticated;
revoke all on function public.configure_calendar(p_category text, p_first integer, p_solution integer, p_days integer[], p_opens time without time zone, p_closes time without time zone, p_holidays date[]) from public,anon,service_role;
grant execute on function public.configure_calendar(p_category text, p_first integer, p_solution integer, p_days integer[], p_opens time without time zone, p_closes time without time zone, p_holidays date[]) to authenticated;
revoke all on function public.configure_service(p_category text, p_hours integer, p_closure integer, p_priority text) from public,anon,service_role;
grant execute on function public.configure_service(p_category text, p_hours integer, p_closure integer, p_priority text) to authenticated;
revoke all on function public.configure_service_levels(p_category text, p_warn integer, p_next integer, p_recipient uuid) from public,anon,service_role;
grant execute on function public.configure_service_levels(p_category text, p_warn integer, p_next integer, p_recipient uuid) to authenticated;
revoke all on function public.open_service_ticket(p_request uuid, p_title text, p_body text, p_category text) from public,anon,service_role;
grant execute on function public.open_service_ticket(p_request uuid, p_title text, p_body text, p_category text) to authenticated;
revoke all on function public.resolution_available(p_ticket uuid) from public,anon,service_role;
grant execute on function public.resolution_available(p_ticket uuid) to authenticated;
revoke all on function public.respond_resolution(p_ticket uuid, p_confirm boolean, p_rating integer) from public,anon,service_role;
grant execute on function public.respond_resolution(p_ticket uuid, p_confirm boolean, p_rating integer) to authenticated;
revoke all on function public.review_service_assignment(p_ticket uuid, p_staff uuid, p_priority text, p_reason text) from public,anon,service_role;
grant execute on function public.review_service_assignment(p_ticket uuid, p_staff uuid, p_priority text, p_reason text) to authenticated;
revoke all on function public.run_service_deadlines() from public,anon,authenticated;
grant execute on function public.run_service_deadlines() to service_role;
revoke all on function public.service_queue_controls() from public,anon,service_role;
grant execute on function public.service_queue_controls() to authenticated;
do $verify$
begin
 if exists(with expected(n,s,r) as (values ('await_requester','public.await_requester(p_ticket uuid, p_reason text) -> boolean','authenticated'),
('configure_calendar','public.configure_calendar(p_category text, p_first integer, p_solution integer, p_days integer[], p_opens time without time zone, p_closes time without time zone, p_holidays date[]) -> boolean','authenticated'),
('configure_service','public.configure_service(p_category text, p_hours integer, p_closure integer, p_priority text) -> boolean','authenticated'),
('configure_service_levels','public.configure_service_levels(p_category text, p_warn integer, p_next integer, p_recipient uuid) -> boolean','authenticated'),
('open_service_ticket','public.open_service_ticket(p_request uuid, p_title text, p_body text, p_category text) -> uuid','authenticated'),
('resolution_available','public.resolution_available(p_ticket uuid) -> boolean','authenticated'),
('respond_resolution','public.respond_resolution(p_ticket uuid, p_confirm boolean, p_rating integer) -> boolean','authenticated'),
('review_service_assignment','public.review_service_assignment(p_ticket uuid, p_staff uuid, p_priority text, p_reason text) -> boolean','authenticated'),
('run_service_deadlines','public.run_service_deadlines() -> integer','service_role'),
('service_queue_controls','public.service_queue_controls() -> jsonb','authenticated'))
 select from expected e where not exists(select from pg_proc p where pronamespace='public'::regnamespace and p.proname=e.n
 and 'public.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||') -> '||pg_get_function_result(p.oid)=e.s
 and p.prosecdef and 'search_path=""'=any(p.proconfig)
 and not exists(select from unnest(array['anon','authenticated','service_role']) x where has_function_privilege(x,p.oid,'execute')<>(x=e.r))))
 then raise exception 'API contract mismatch';end if;
 if exists(select from unnest(array['liveschool_internal.support_clock'::regclass,'liveschool_internal.support_policy'::regclass,'liveschool_internal.support_log'::regclass]) t cross join unnest(array['authenticated','service_role','anon']) r where not (select relrowsecurity from pg_class where oid=t) or has_table_privilege(r,t,'select,insert,update,delete,truncate,references,trigger,maintain')) then raise exception 'Private table grant or RLS mismatch';end if;
 if (select count(*) from public.support_requests)<>2 or (select count(*) from public.support_replies)<>2 or exists(select from liveschool_internal.support_policy) then raise exception 'Support baseline changed';end if;
end $verify$;
rollback;
select not exists(select from pg_proc where pronamespace='public'::regnamespace and proname in ('await_requester','configure_calendar','configure_service','configure_service_levels','open_service_ticket','resolution_available','respond_resolution','review_service_assignment','run_service_deadlines','service_queue_controls')) as rolled_back;
