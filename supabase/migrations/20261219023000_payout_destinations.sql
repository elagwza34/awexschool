begin;
create table finance.destinations(
 id uuid primary key,teacher uuid not null references public.profiles(user_id),
 channel text not null check(channel in ('bank','wallet','instapay')), suffix text not null check(suffix ~ '^[A-Za-z0-9]{4}$'),
 sealed text not null check(length(sealed) between 48 and 512 and sealed ~ '^[A-Za-z0-9_-]+$'),submitted timestamptz not null default clock_timestamp(),
 verified timestamptz, reviewer uuid, accepted boolean, reason text, decided timestamptz,effective timestamptz,check(reviewer<>teacher));
create unique index one_destination_request on finance.destinations(teacher) where accepted is null;
create index effective_destination on finance.destinations(teacher,effective desc) where accepted;
create table finance.payout_destinations(payout uuid primary key references finance.payouts(id),destination uuid references finance.destinations(id));
alter table finance.destinations enable row level security;
alter table finance.payout_destinations enable row level security;
revoke all on finance.destinations,finance.payout_destinations from public,anon,authenticated;
create trigger retain_instruction before update or delete on finance.payout_destinations for each row execute function finance.immutable();
create function finance.freeze_instruction() returns trigger language plpgsql security definer set search_path='' as $$
declare t uuid;
begin
 select teacher into strict t from finance.earnings where id=new.earning;
 perform pg_advisory_xact_lock(hashtextextended(t::text,617));
 insert into finance.payout_destinations(payout,destination) values(new.id,(select id from finance.destinations where teacher=t and accepted
 and effective<=clock_timestamp() order by effective desc,id limit 1));
 return new;
end $$;
create trigger freeze_destination after insert on finance.payouts for each row execute function finance.freeze_instruction();
create function finance.destination_reviewer(t uuid) returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid()<>t and liveschool_internal.messaging_active(auth.uid(),array['admin']) and exists(
 select from finance.agreements a where a.teacher=t and finance.allowed(auth.uid(),a.course,'payouts'));
$$;
-- A teacher JWT alone cannot supply an arbitrary ciphertext or select a disabled channel.
create table finance.destination_envelopes(
 id uuid primary key,teacher uuid not null,channel text not null,suffix text not null,
 digest bytea not null,expires timestamptz not null);
alter table finance.destination_envelopes enable row level security;
revoke all on finance.destination_envelopes from public,anon,authenticated;
create function public.bind_destination(p_id uuid,p_teacher uuid,p_channel text,p_suffix text,p_sealed text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not liveschool_internal.messaging_active(p_teacher,array['teacher']) then return false; end if;
 delete from finance.destination_envelopes where expires<=clock_timestamp();
 insert into finance.destination_envelopes values(p_id,p_teacher,p_channel,p_suffix,sha256(convert_to(p_sealed,'UTF8')),clock_timestamp()+interval '2 minutes')
 on conflict do nothing;
 return found;
end $$;
revoke all on function public.bind_destination(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.bind_destination(uuid,uuid,text,text,text) to service_role;
create function public.submit_destination(p_id uuid,p_channel text,p_suffix text,p_sealed text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if not liveschool_internal.messaging_active(auth.uid(),array['teacher']) or not liveschool_internal.assured() then return false; end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,617));
 delete from finance.destination_envelopes where id=p_id and teacher=auth.uid() and channel=p_channel and suffix=p_suffix
 and digest=sha256(convert_to(p_sealed,'UTF8')) and expires>clock_timestamp();
 if not found then return false; end if;
 if exists(select from finance.destinations where teacher=auth.uid() and accepted and effective>clock_timestamp()) then return false; end if;
 insert into finance.destinations(id,teacher,channel,suffix,sealed) values(p_id,auth.uid(),p_channel,p_suffix,p_sealed)
 on conflict do nothing;
 if not found then return false; end if;
 perform finance.log('destination_submitted',p_id,null,to_jsonb(p_channel),'Requires identity confirmation');
 return true;
end $$;
create function public.verify_destination(p_id uuid,p_cancel boolean default false) returns boolean
language plpgsql security definer set search_path='' as $$
declare r finance.destinations;
begin
 if not liveschool_internal.messaging_active(auth.uid(),array['teacher']) or not liveschool_internal.assured() then return false; end if;
 select * into r from finance.destinations where teacher=auth.uid() and id=p_id and accepted is null for update;
 if not found then return false; end if;
 if p_cancel then
 update finance.destinations set accepted=false,reason='سحب المدرس الطلب',decided=clock_timestamp() where id=p_id;
 perform finance.log('destination_cancelled',p_id,null,null,'Withdrawn');return true;
 end if;
 if r.verified is not null or not exists(select from jsonb_array_elements(nullif(current_setting('request.jwt.claims',true),'')::jsonb->'amr') m
 where m->>'method'='totp' and to_timestamp((m->>'timestamp')::bigint)>r.submitted
 and to_timestamp((m->>'timestamp')::bigint) between now()-interval '5 minutes' and clock_timestamp()) then return false; end if;
 update finance.destinations set verified=clock_timestamp() where id=p_id;
 perform finance.log('destination_verified',p_id,null,null,'TOTP');
 insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
 select user_id,'operation_pending',p_id::text,p_id from public.account_roles where role_code='admin' and user_id<>r.teacher and exists(select from finance.agreements a where a.teacher=r.teacher and finance.allowed(user_id,a.course,'payouts')) on conflict do nothing;
 return true;
end $$;
create function public.review_destination(p_id uuid,p_accept boolean,p_reason text,p_effective timestamptz default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare t uuid; stamp timestamptz;
begin
 if p_accept is null or not liveschool_internal.assured() or coalesce(length(trim(p_reason)),0) not between 1 and 500
 or (p_effective is not null and (not isfinite(p_effective) or p_effective<now())) then return false; end if;
 select teacher into t from finance.destinations where id=p_id and verified is not null and accepted is null;
 if not found or not finance.destination_reviewer(t) then return false; end if;
 perform pg_advisory_xact_lock(hashtextextended(t::text,617));
 stamp:=clock_timestamp();
 update finance.destinations set accepted=p_accept,decided=stamp,reviewer=auth.uid(),reason=trim(p_reason),
 effective=case when p_accept then greatest(stamp,p_effective) end where id=p_id and accepted is null;
 if not found then return false; end if;
 perform finance.log('destination_decided',p_id,null,to_jsonb(p_accept),'Review completed');
 perform liveschool_internal.notify_event(t,'destination_review',p_id::text,p_id);
 return true;
end $$;
create function public.destination_history(p_admin boolean) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',d.id,'name',p.display_name,'submitted',d.submitted,'verified',d.verified,
 'accepted',d.accepted,'effective',d.effective,'channel',d.channel,'suffix',d.suffix,'reason',d.reason,
 'current',d.accepted and d.effective<=now() and not exists(select from finance.destinations n where n.teacher=d.teacher and n.accepted and n.effective>d.effective and n.effective<=now()))
 order by d.submitted desc),'[]'::jsonb) from finance.destinations d join public.profiles p on p.user_id=d.teacher
 where case when p_admin then d.verified is not null and finance.destination_reviewer(d.teacher)
 else auth.uid()=d.teacher and liveschool_internal.messaging_active(auth.uid(),array['teacher']) end
$$;
create function public.read_instruction(p_payout uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare r finance.destinations;
begin
 if not liveschool_internal.assured() then return null; end if;
 select d.* into r from finance.payout_destinations x join finance.destinations d on d.id=x.destination join finance.payouts p on p.id=x.payout
 join finance.earnings e on e.id=p.earning and e.teacher=d.teacher join finance.agreements a on a.id=e.agreement
 where x.payout=p_payout and p.settled_at is null and p.approved_by<>auth.uid() and finance.allowed(auth.uid(),a.course,'payouts')
 and finance.destination_reviewer(d.teacher);
 if not found then return null; end if;
 perform finance.log('instruction_read',p_payout,null,to_jsonb(r.id),'Authorized transfer');
 return jsonb_build_object('id',r.id,'teacher',r.teacher,'channel',r.channel,'suffix',r.suffix,'sealed',r.sealed);
end $$;
revoke all on function finance.freeze_instruction(),finance.destination_reviewer(uuid),public.read_instruction(uuid),public.submit_destination(uuid,text,text,text),public.verify_destination(uuid,boolean),public.review_destination(uuid,boolean,text,timestamptz),public.destination_history(boolean) from public,anon,authenticated;
grant execute on function public.read_instruction(uuid),public.submit_destination(uuid,text,text,text),public.verify_destination(uuid,boolean),public.review_destination(uuid,boolean,text,timestamptz),public.destination_history(boolean) to authenticated;
commit;
