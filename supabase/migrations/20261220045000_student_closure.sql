begin;
set local lock_timeout='4s';
alter table liveschool_internal.operational_requests drop constraint operational_requests_kind_check,
 add constraint operational_requests_kind_check check(kind in ('excuse','inquiry','termination','recommend','report','internal','shared','complaint','parent_review','transfer','attendance_review','learner_record','assessment_review','student_closure'));
create table liveschool_internal.closure_checks(
 request uuid primary key references liveschool_internal.operational_requests,verifier uuid not null,
 identity_reference text not null check(length(trim(identity_reference)) between 6 and 120),
 retention_reference text not null check(length(trim(retention_reference)) between 6 and 120),
 reviewed_at timestamptz not null default clock_timestamp(),executed_at timestamptz);
alter table liveschool_internal.closure_checks enable row level security;
revoke all on liveschool_internal.closure_checks from public,anon,authenticated;
create function liveschool_internal.student_holds(u uuid) returns jsonb language sql volatile security definer set search_path='' as $$
 select jsonb_build_object(
 'access',(select count(*) from finance.entitlements where student=u and revoked_at is null and grace_ends_at>clock_timestamp())
 +(select count(*) from public.course_enrollments where student_id=u and status='active')
 +(select count(*) from public.remedial_memberships m join public.remedial_classes c on c.id=m.class_id where m.student_id=u and m.removed_at is null and c.status in ('scheduled','active')),
 'orders',(select count(*) from finance.orders o where (student=u or payer=u) and cancelled_at is null
 and (not exists(select from finance.entitlements e where e.order_id=o.id)
 or exists(select from finance.claims c where c.order_id=o.id and c.state not in ('confirmed','rejected'))
 or coalesce((select sum(amount_minor) from finance.postings p where p.order_id=o.id and p.kind='collection'),0)<o.payable_minor))
 +(select count(*) from public.group_join_requests where student_id=u and (status='paid' or (status='reserved' and expires_at>now()))),
 'refunds',(select count(*) from finance.refunds r join finance.claims c on c.id=r.claim join finance.orders o on o.id=c.order_id
 where (o.student=u or o.payer=u) and r.settled_at is null and r.rejected_at is null),
 'cases',(select count(*) from public.support_requests r left join liveschool_internal.support_clock c on c.ticket=r.id
 where r.requester_id=u and c.closed_at is null)
 +(select count(*) from liveschool_internal.operational_requests where (actor=u or student=u) and kind not in ('internal','student_closure') and reviewed is null),
 'roles',(select count(*) from public.account_roles where user_id=u and role_code<>'student'))
$$;
revoke all on function liveschool_internal.student_holds(uuid) from public,anon,authenticated;
create function public.request_student_closure(p_body text,p_token uuid) returns boolean language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); k uuid;
begin
 if not coalesce(liveschool_internal.messaging_active(u,array['student']),false) or coalesce(length(trim(p_body)),0) not between 3 and 500
 or exists(select from public.account_roles where user_id=u and role_code<>'student') then return false;end if;
 perform 1 from public.profiles where user_id=u for update;
 if exists(select from liveschool_internal.operational_requests where actor=u and kind='student_closure' and decision is not false) then return false;end if;
 insert into liveschool_internal.operational_requests(actor,resource,student,kind,body,token)
 values(u,u,u,'student_closure',trim(p_body),p_token) on conflict do nothing returning id into k;
 if k is null then return false;end if;
 insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
 select user_id,'operation_pending',k::text,k from public.account_roles where role_code='admin'
 and liveschool_internal.messaging_active(user_id,array['admin']) on conflict do nothing;
 return true;
end $$;
create function public.closure_summary() returns jsonb language sql volatile security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'name',p.display_name,'at',o.submitted,'body',o.body,
 'student',o.actor,'decision',o.decision,'reply',o.reply,'executed',c.executed_at,
 'holds',case when o.decision is null and auth.uid()<>o.actor then liveschool_internal.student_holds(o.student) end)
 order by o.submitted desc),'[]'::jsonb) from liveschool_internal.operational_requests o
 join public.profiles p on p.user_id=o.actor left join liveschool_internal.closure_checks c on c.request=o.id
 where o.kind='student_closure' and (liveschool_internal.messaging_active(auth.uid(),array['admin'])
 or (o.actor=auth.uid() and liveschool_internal.messaging_active(auth.uid(),array['student'])))
$$;
create function liveschool_internal.guard_closure() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from liveschool_internal.closure_checks where request=new.id and verifier=auth.uid())
 or exists(select from jsonb_each_text(liveschool_internal.student_holds(new.actor)) where value::int<>0)
 then raise insufficient_privilege;end if;
 return new;
end $$;
revoke all on function liveschool_internal.guard_closure() from public,anon,authenticated;
create trigger enforce_closure_review before update on liveschool_internal.operational_requests for each row
 when(new.kind='student_closure' and new.decision is true) execute function liveschool_internal.guard_closure();
create function public.review_student_closure(p_id uuid,p_accept boolean,p_identity text,p_retention text,p_reply text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not coalesce(liveschool_internal.messaging_active(auth.uid(),array['admin']),false) then return false;end if;
 perform 1 from liveschool_internal.operational_requests where id=p_id and kind='student_closure' and decision is null and actor<>auth.uid() for update;
 if not found then return false;end if;
 if p_accept then
  insert into liveschool_internal.closure_checks(request,verifier,identity_reference,retention_reference)
  values(p_id,auth.uid(),trim(p_identity),trim(p_retention));
 end if;
 if not coalesce(public.decide_operation(p_id,p_accept,p_reply),false) then raise insufficient_privilege;end if;
 return true;
end $$;
create function public.finish_student_closure(p_id uuid) returns boolean language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();
begin
 if not coalesce(liveschool_internal.messaging_active(u,array['student']),false) then return false;end if;
 perform 1 from public.profiles where user_id=u and status='active' for update;
 if not found then return false;end if;
 perform 1 from liveschool_internal.operational_requests o join liveschool_internal.closure_checks c on c.request=o.id
 where o.id=p_id and o.kind='student_closure' and o.actor=u and o.decision and c.executed_at is null for update;
 if not found or exists(select from jsonb_each_text(liveschool_internal.student_holds(u)) where value::int<>0) then return false;end if;
 update public.profiles set status='disabled' where user_id=u;
 update liveschool_internal.closure_checks set executed_at=clock_timestamp() where request=p_id;
 return true;
end $$;
revoke all on function public.request_student_closure(text,uuid),public.closure_summary(),public.review_student_closure(uuid,boolean,text,text,text),public.finish_student_closure(uuid) from public,anon;
grant execute on function public.request_student_closure(text,uuid),public.closure_summary(),public.review_student_closure(uuid,boolean,text,text,text),public.finish_student_closure(uuid) to authenticated;
commit;
