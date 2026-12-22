begin;
set local lock_timeout='2s';
set local statement_timeout='12s';

-- Preserve existing student decisions. Only a guardian action adds a separate actor receipt.
create table liveschool_internal.guardian_choice_actors(
 action_id bigint primary key references liveschool_internal.recommendation_actions(id),
 guardian uuid not null references public.profiles(user_id)
);
alter table liveschool_internal.guardian_choice_actors enable row level security;
revoke all on liveschool_internal.guardian_choice_actors from public,anon,authenticated,service_role;

create function public.guardian_recommendations(p_student uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select case when auth.uid()<>p_student and liveschool_internal.scoped_family('academic',auth.uid(),p_student)
 then coalesce(jsonb_agg(jsonb_build_object('id',o.id,'title',coalesce(c.title,r.name),
   'choice',(select a.choice from liveschool_internal.recommendation_actions a where a.request=o.id order by a.id desc limit 1))
   order by o.id),'[]'::jsonb) end
 from liveschool_internal.operational_requests o
 left join public.learning_groups g on g.id=o.resource
 left join public.courses c on c.id=g.course_id
 left join public.remedial_classes r on r.id=o.resource
 where o.student=p_student and o.decision and o.kind='recommend'
 and liveschool_internal.teaches_member(o.actor,o.resource,o.student)
$$;

create function public.guardian_recommendation_choice(p_student uuid,p_request uuid,p_choice text) returns boolean
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); receipt bigint;
begin
 if actor is null or actor=p_student or p_choice is null or p_choice not in ('saved','declined') then return false; end if;
 perform 1 from public.guardian_links where guardian_id=actor and student_id=p_student for share;
 if not found or liveschool_internal.scoped_family('academic',actor,p_student) is not true
 or liveschool_internal.scoped_family('booking',actor,p_student) is not true then return false;end if;
 perform 1 from liveschool_internal.operational_requests o
 where o.id=p_request and o.student=p_student and o.decision and o.kind='recommend'
 and liveschool_internal.teaches_member(o.actor,o.resource,o.student) for update;
 if not found then return false;end if;
 if (select a.choice from liveschool_internal.recommendation_actions a where a.request=p_request order by a.id desc limit 1)=p_choice then return true;end if;
 insert into liveschool_internal.recommendation_actions(request,choice) values(p_request,p_choice) returning id into receipt;
 insert into liveschool_internal.guardian_choice_actors values(receipt,actor);
 return true;
end $$;
revoke all on function public.guardian_recommendations(uuid),public.guardian_recommendation_choice(uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.guardian_recommendations(uuid),public.guardian_recommendation_choice(uuid,uuid,text) to authenticated;
notify pgrst,'reload schema';
commit;
