begin;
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
create function public.run_service_deadlines() returns int language plpgsql security definer set search_path='' as $$
declare row_data record; manager uuid; n int:=0;
begin
 for row_data in select r.id,r.status,r.requester_id,r.assigned_staff_id from public.support_requests r
 join liveschool_internal.support_clock c on c.ticket=r.id
 where c.closed_at is null and ((r.status='resolved' and c.close_at<=now()) or
 (r.status<>'resolved' and r.escalated_manager_id is null and c.escalated_at is null and c.escalate_at<=now()))
 order by coalesce(c.close_at,c.escalate_at),r.id limit 100 for update of r,c skip locked loop
 if row_data.status='resolved' then
 update liveschool_internal.support_clock set closed_at=clock_timestamp() where ticket=row_data.id;
 insert into liveschool_internal.support_log(ticket,event) values(row_data.id,'timeout');
 else
 select user_id into manager from public.account_roles where role_code='manager' and user_id<>row_data.requester_id
 and user_id is distinct from row_data.assigned_staff_id and liveschool_internal.messaging_active(user_id,array['manager'])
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
 return n;
end $$;
revoke all on function public.run_service_deadlines() from public,anon,authenticated;
grant execute on function public.run_service_deadlines() to service_role;
create function public.resolution_available(p_ticket uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.support_requests r join liveschool_internal.support_clock c on c.ticket=r.id
 where r.id=p_ticket and r.requester_id=auth.uid() and liveschool_internal.messaging_active(auth.uid())
 and r.status='resolved' and c.closed_at is null and (c.close_at is null or c.close_at>now()))
$$;
revoke all on function public.configure_service(text,int,int,text),public.open_service_ticket(uuid,text,text,text),public.respond_resolution(uuid,boolean,int),public.resolution_available(uuid) from public,anon;
grant execute on function public.configure_service(text,int,int,text),public.open_service_ticket(uuid,text,text,text),public.respond_resolution(uuid,boolean,int),public.resolution_available(uuid) to authenticated;
create function public.service_queue_controls() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
 'rules',(select jsonb_agg(jsonb_build_object('category',category,'hours',hours,'closure',closure,'priority',priority)) from liveschool_internal.support_policy),
 'staff',(select jsonb_agg(jsonb_build_object('id',r.user_id,'name',p.display_name,'role',r.role_code))
 from public.account_roles r join public.profiles p on p.user_id=r.user_id
 where role_code in ('customer_service','support') and liveschool_internal.messaging_active(r.user_id,array[r.role_code])),
 'tickets',(select jsonb_agg(to_jsonb(q)) from (select r.id,r.title,r.service_category,r.assigned_staff_id,c.priority,c.escalate_at
 from public.support_requests r join liveschool_internal.support_clock c on c.ticket=r.id
 where r.status<>'resolved' order by (priority='urgent') desc,c.escalate_at,r.created_at limit 100) q))
 where liveschool_internal.messaging_active(auth.uid(),array['admin'])
$$;
create function public.change_service_assignment(p_ticket uuid,p_staff uuid,p_priority text)
returns boolean language plpgsql security definer set search_path='' as $$
declare r public.support_requests;
begin
 if not liveschool_internal.messaging_active(auth.uid(),array['admin']) or p_priority is null or p_priority not in ('standard','urgent') then return false; end if;
 select * into r from public.support_requests where id=p_ticket and status<>'resolved' and requester_id<>p_staff for update;
 if not found or not liveschool_internal.messaging_active(p_staff,array[case when r.service_category='technical' then 'support' else 'customer_service' end]) then return false; end if;
 update liveschool_internal.support_clock set priority=p_priority where ticket=p_ticket;
 if not found then return false; end if;
 update public.support_requests set assigned_staff_id=p_staff where id=p_ticket;
 insert into liveschool_internal.support_log(ticket,actor,event,info) values(p_ticket,auth.uid(),'assignment',jsonb_build_array(r.assigned_staff_id,p_staff,p_priority));
 insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
 values(p_staff,'support_reply','assignment:'||gen_random_uuid(),p_ticket);
 return true;
end $$;
revoke all on function public.service_queue_controls(),public.change_service_assignment(uuid,uuid,text) from public,anon;
grant execute on function public.service_queue_controls(),public.change_service_assignment(uuid,uuid,text) to authenticated;
commit;
