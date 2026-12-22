begin;
set local lock_timeout='2s';
create function liveschool_internal.family_decision_notice() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.guardian is not null and new.reviewer is distinct from new.guardian
 and liveschool_internal.messaging_active(new.guardian,array['parent'])
 and not exists(select from auth.users where id in(new.guardian,new.student) and raw_app_meta_data?'qa_run') then
   insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
   values(new.guardian,'family_link_decision',new.id::text,new.id)
   on conflict(recipient_id,event_type,event_key) do nothing;
 end if;
 return new;
end $$;
revoke all on function liveschool_internal.family_decision_notice() from public,anon,authenticated,service_role;
create trigger family_decision_notice after update of closed on liveschool_internal.family_requests
 for each row when (old.closed is null and new.closed is not null and new.decision is not null and new.reviewer is not null)
 execute function liveschool_internal.family_decision_notice();
commit;
