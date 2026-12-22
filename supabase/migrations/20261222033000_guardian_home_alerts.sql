begin;
set local lock_timeout='3s';
set local statement_timeout='15s';

-- A priority card needs an indication only. Never return monetary amounts or recommendation notes.
create function public.guardian_home_alerts(p_student uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); flags jsonb:='{}';
begin
 if actor is null or actor=p_student or liveschool_internal.family_scope(actor,p_student) is not true then
   return null;
 end if;
 if liveschool_internal.scoped_family('finance',actor,p_student) then
   flags:=flags||jsonb_build_object('balance',exists(
     select from jsonb_array_elements(public.family_balances(p_student,false)) b
     where b->>'student'=p_student::text and b->>'cancelled'='false' and (b->>'remaining')::numeric>0));
 end if;
 if liveschool_internal.scoped_family('academic',actor,p_student) then
   flags:=flags||jsonb_build_object('recommendation',exists(
     select from liveschool_internal.operational_requests o
     where o.student=p_student and o.decision and o.kind='recommend'
       and liveschool_internal.teaches_member(o.actor,o.resource,o.student)
       and not exists(select from liveschool_internal.recommendation_actions a where a.request=o.id)));
 end if;
 return flags;
end $$;
revoke all on function public.guardian_home_alerts(uuid) from public,anon,authenticated,service_role;
grant execute on function public.guardian_home_alerts(uuid) to authenticated;
-- Display names are not identifiers and may be identical across siblings.
create function public.guardian_child_stages(p_student uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or auth.uid()=p_student or liveschool_internal.scoped_family('payments',auth.uid(),p_student) is not true then
   return '[]'::jsonb;
 end if;
 return (select coalesce(jsonb_agg(i.item order by i.seq),'[]'::jsonb)
   from jsonb_array_elements(public.family_stages()) with ordinality i(item,seq)
   join finance.orders o on o.id=(i.item->>'order')::uuid and o.student=p_student);
end $$;
revoke all on function public.guardian_child_stages(uuid) from public,anon,authenticated,service_role;
grant execute on function public.guardian_child_stages(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
