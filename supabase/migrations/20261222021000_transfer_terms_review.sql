begin;
set local lock_timeout='3s';
set local statement_timeout='20s';

-- A review of different terms never authorizes moving a seat or changing a payment.
create table liveschool_internal.transfer_terms(
 request uuid primary key references liveschool_internal.operational_requests,
 original_group uuid not null references public.learning_groups,
 financial_review text check(length(btrim(financial_review)) between 3 and 220)
);
alter table liveschool_internal.transfer_terms enable row level security;
revoke all on liveschool_internal.transfer_terms from public,anon,authenticated,service_role;

create function public.transfer_review_sources(p_student uuid)
returns table(item uuid,source_group uuid,label text)
language sql stable security definer set search_path='' as $$
 select e.order_id,g.id,g.name::text
 from finance.entitlements e join public.group_members m on m.group_id=e.group_id and m.student_id=e.student
 join public.learning_groups g on g.id=e.group_id and g.course_id=e.course and g.active
 where e.student=p_student and liveschool_internal.messaging_active(p_student,array['student'])
 and (auth.uid()=p_student or liveschool_internal.guardian_can_request(p_student,'transfer',auth.uid()))
 and finance.access_allowed(p_student,e.course,g.id)
$$;

create function public.request_transfer_terms(p_student uuid,p_item uuid,p_body text,p_token uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare k uuid; src record;
begin
 if p_token is null or coalesce(length(btrim(p_body)),0) not between 3 and 500 then return false;end if;
 select * into src from public.transfer_review_sources(p_student) where item=p_item;
 if not found then return false;end if;
 insert into liveschool_internal.operational_requests(actor,student,resource,kind,body,token)
 values(auth.uid(),p_student,p_item,'transfer','مراجعة شروط نقل مختلفة دون تنفيذ · '||left(src.label,120)||E'\n'||btrim(p_body),p_token)
 on conflict do nothing returning id into k;
 if k is null then return false;end if;
 insert into liveschool_internal.transfer_terms(request,original_group) values(k,src.source_group);
 insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
 select user_id,'operation_pending',k::text,k from public.account_roles where role_code='admin'
 and liveschool_internal.messaging_active(user_id,array['admin']) and user_id<>auth.uid() on conflict do nothing;
 return true;
end $$;

create function public.answer_transfer_terms(p_id uuid,p_financial text,p_decision text)
returns boolean language plpgsql security definer set search_path='' as $$
declare o liveschool_internal.operational_requests; g uuid;
begin
 if coalesce(length(btrim(p_financial)),0) not between 3 and 220 or coalesce(length(btrim(p_decision)),0) not between 3 and 220
 or liveschool_internal.has_active_role(auth.uid(),array['admin']) is not true then return false;end if;
 select * into o from liveschool_internal.operational_requests where id=p_id and actor<>auth.uid()
 and not (auth.uid()=any(excluded_staff)) and reviewed is null and kind='transfer' for update;
 if not found then return false; end if;
 select original_group into g from liveschool_internal.transfer_terms where request=o.id and financial_review is null for update;
 if not found or exists(select from liveschool_internal.guardian_action_holds where request=o.id)
 or not exists(select from finance.entitlements e join public.group_members m on m.group_id=e.group_id and m.student_id=e.student
   where e.order_id=o.resource and e.student=o.student and e.group_id=g and finance.access_allowed(e.student,e.course,g))
 or liveschool_internal.messaging_active(o.student,array['student']) is not true then return false;end if;
 update liveschool_internal.transfer_terms set financial_review=btrim(p_financial) where request=o.id;
 update liveschool_internal.operational_requests set decision=true,reviewer=auth.uid(),reviewed=clock_timestamp(),
 reply='مراجعة فقط دون نقل أو تحصيل · '||btrim(p_financial)||' · '||btrim(p_decision) where id=o.id;
 insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
 values(o.actor,'operation_transfer',o.id::text,o.resource);
 return true;
end $$;
revoke all on function public.transfer_review_sources(uuid),public.request_transfer_terms(uuid,uuid,text,uuid),
 public.answer_transfer_terms(uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function public.transfer_review_sources(uuid),public.request_transfer_terms(uuid,uuid,text,uuid),
 public.answer_transfer_terms(uuid,text,text) to authenticated;
notify pgrst,'reload schema';
commit;
