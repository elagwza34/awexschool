begin;
set local lock_timeout='3s';
set local statement_timeout='25s';

create table liveschool_internal.guardian_exits(
 id uuid primary key default gen_random_uuid(), guardian uuid not null references public.profiles(user_id),
 opened timestamptz not null default clock_timestamp(), state text not null default 'requested'
 check(state in ('requested','rejected','closing','closed','reopening','reopened')),
 reviewer uuid, reason text, verification text, settlement text, reviewed timestamptz,
 closed timestamptz, ban_until timestamptz, renewed_by uuid, renewal text, renewed timestamptz,
 transition_id uuid, security_hold boolean not null default false
);
create unique index guardian_exit_active on liveschool_internal.guardian_exits(guardian)
 where state not in ('rejected','reopened');
create table liveschool_internal.guardian_exit_links(
 request uuid references liveschool_internal.guardian_exits, student uuid, permissions text[],
 primary key(request,student)
);
alter table liveschool_internal.guardian_exits enable row level security;
alter table liveschool_internal.guardian_exit_links enable row level security;
revoke all on liveschool_internal.guardian_exits,liveschool_internal.guardian_exit_links from public,anon,authenticated,service_role;

create function public.request_guardian_exit() returns boolean
language plpgsql security definer set search_path='' as $$
declare g uuid:=auth.uid(); k uuid;
begin
 if liveschool_internal.messaging_active(g,array['parent']) is not true then return false;end if;
 perform 1 from public.profiles where user_id=g and status='active' for update;
 if not found or exists(select from public.account_roles where user_id=g and role_code<>'parent') then return false;end if;
 insert into liveschool_internal.guardian_exits(guardian) values(g) on conflict do nothing returning id into k;
 if k is null then return false;end if;
 insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
 select user_id,'guardian_exit',k::text,k from public.account_roles where role_code='admin'
 and liveschool_internal.messaging_active(user_id,array['admin']);
 return true;
end $$;

create function public.guardian_exit_queue() returns table(id uuid,guardian uuid,display_name text,state text,
 opened timestamptz,reason text,links bigint,pending_refunds bigint,unresolved_claims bigint,security_hold boolean)
language sql stable security definer set search_path='' as $$
 select e.id,e.guardian,p.display_name::text,e.state,e.opened,e.reason,
 (select count(*) from public.guardian_links where guardian_id=e.guardian),
 (select count(*) from finance.refunds r join finance.claims c on c.id=r.claim
   where c.submitted_by=e.guardian and r.rejected_at is null and r.settled_at is null),
 (select count(*) from finance.claims c where c.submitted_by=e.guardian and c.state not in ('confirmed','rejected')),
 e.security_hold
 from liveschool_internal.guardian_exits e join public.profiles p on p.user_id=e.guardian
 where (liveschool_internal.messaging_active(auth.uid(),array['admin']) and e.guardian<>auth.uid() and e.state not in ('rejected','reopened'))
 or (e.guardian=auth.uid() and liveschool_internal.messaging_active(auth.uid(),array['parent']))
 order by e.opened desc
$$;

-- Generic account activation cannot bypass renewed identity checks. A separate security suspension takes precedence.
create function liveschool_internal.guard_exit_transition() returns trigger
language plpgsql security definer set search_path='' as $$
declare e liveschool_internal.guardian_exits;
begin
 select * into e from liveschool_internal.guardian_exits where guardian=new.target and state in ('closing','closed','reopening') for update;
 if found and e.transition_id is distinct from new.request_id then
   if new.operation='reactivate' then raise insufficient_privilege;end if;
   update liveschool_internal.guardian_exits set security_hold=true where id=e.id;
 end if;
 return new;
end $$;
create trigger guard_exit_transition before insert on liveschool_internal.account_transition
 for each row execute function liveschool_internal.guard_exit_transition();

create function public.process_guardian_exit(p_actor uuid,p_id uuid,p_target uuid,p_request uuid,p_action text,
 p_step text,p_reason text,p_identity text,p_settlement text) returns text
language plpgsql security definer set search_path='' as $$
declare e liveschool_internal.guardian_exits; outcome text; suspended timestamptz;
begin
 if p_actor is null or p_target is null or p_request is null or p_actor=p_target or p_step is null
 or p_step not in ('begin','failed','verify') or p_action is null or p_action not in ('deactivate','reactivate','reject')
 or liveschool_internal.messaging_active(p_actor,array['admin']) is not true then return 'denied';end if;
 perform 1 from public.profiles where user_id in(p_actor,p_target) order by user_id for update;
 select * into e from liveschool_internal.guardian_exits where id=p_id and guardian=p_target for update;
 if not found or e.security_hold or not exists(select from public.account_roles where user_id=p_target and role_code='parent')
 or exists(select from public.account_roles where user_id=p_target and role_code<>'parent') then return 'denied';end if;
 if p_step='begin' then
   if coalesce(length(btrim(p_reason)),0) not between 3 and 500 then return 'denied';end if;
   if p_action='reject' and e.state='requested' then
     update liveschool_internal.guardian_exits set state='rejected',reviewer=p_actor,reason=btrim(p_reason),reviewed=clock_timestamp() where id=e.id;
     insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
      values(p_target,'guardian_exit_decision',e.id::text,e.id);
     return 'rejected';
   end if;
   if coalesce(length(btrim(p_identity)),0) not between 6 and 120 then return 'denied';end if;
   if p_action='deactivate' and e.state in ('requested','closing') then
     if coalesce(length(btrim(p_settlement)),0) not between 6 and 120 then return 'denied';end if;
     if e.state='requested' and (not exists(select from public.profiles where user_id=p_target and status='active')
       or exists(select from auth.users where id=p_target and (banned_until>now() or deleted_at is not null))) then return 'denied';end if;
     update liveschool_internal.guardian_exits set state='closing',transition_id=p_request,
      verification=coalesce(verification,btrim(p_identity)),settlement=coalesce(settlement,btrim(p_settlement)),
      reviewer=coalesce(reviewer,p_actor),reason=coalesce(reason,btrim(p_reason)),reviewed=coalesce(reviewed,clock_timestamp()) where id=e.id;
   elsif p_action='reactivate' and e.state in ('closed','reopening') then
     select banned_until into suspended from auth.users where id=p_target and deleted_at is null;
     if not found or (suspended is distinct from e.ban_until and (e.state='closed' or suspended>clock_timestamp()))
       or exists(select from public.guardian_links where guardian_id=p_target)
       or exists(select from auth.sessions where user_id=p_target)
       or exists(select from auth.refresh_tokens where user_id=p_target::text and revoked is not true)
       or btrim(p_identity)=e.verification then return 'denied';end if;
     update liveschool_internal.guardian_exits set state='reopening',transition_id=p_request,
       renewal=btrim(p_identity),renewed_by=p_actor where id=e.id;
   else return 'denied';end if;
 elsif p_request is distinct from e.transition_id or not ((p_action='deactivate' and e.state='closing')
 or (p_action='reactivate' and e.state='reopening')) then return 'denied';end if;
 outcome:=public.transition_account(p_actor,p_target,p_request,p_action,p_step);
 if p_step='begin' then
   if outcome is distinct from 'pending' then raise exception 'transition unavailable';end if;
   if e.state='requested' then
     -- Preserve every historical permission before withdrawing only the current relationship.
     with withdrawn as (delete from public.guardian_links where guardian_id=p_target returning student_id,guardian_access)
     insert into liveschool_internal.guardian_exit_links select e.id,student_id,guardian_access from withdrawn;
     update liveschool_internal.family_requests set closed=clock_timestamp()
       where guardian=p_target and closed is null;
   end if;
 elsif outcome='complete' then
   if p_action='deactivate' then
     update liveschool_internal.guardian_exits set state='closed',closed=clock_timestamp(),
       ban_until=(select banned_until from auth.users where id=p_target) where id=e.id;
   else
     update liveschool_internal.guardian_exits set state='reopened',renewed=clock_timestamp() where id=e.id;
     insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
      values(p_target,'guardian_exit_decision',e.id::text,e.id);
   end if;
 end if;
 return outcome;
exception when raise_exception then return 'denied';
end $$;
revoke all on function liveschool_internal.guard_exit_transition(),public.request_guardian_exit(),public.guardian_exit_queue(),
 public.process_guardian_exit(uuid,uuid,uuid,uuid,text,text,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.request_guardian_exit(),public.guardian_exit_queue() to authenticated;
grant execute on function public.process_guardian_exit(uuid,uuid,uuid,uuid,text,text,text,text,text) to service_role;
notify pgrst,'reload schema';
commit;
