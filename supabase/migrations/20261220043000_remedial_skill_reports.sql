begin;
set local lock_timeout='4s';
create table academic.remedial_skills(
 class_id uuid not null references public.remedial_classes(id),ordinal int not null check(ordinal between 1 and 200),
 skill text not null check(length(skill) between 2 and 70),primary key(class_id,ordinal));
alter table academic.remedial_skills enable row level security;
revoke all on academic.remedial_skills from public,anon,authenticated;

create function public.prepare_mapped_pair(p_class uuid,p_template uuid,p_final uuid,p_rubric text,p_duration int,p_pass numeric,
 p_until timestamptz,p_before timestamptz,p_skills text[]) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if not coalesce(liveschool_internal.messaging_active(auth.uid(),array['teacher']),false)
 or array_ndims(p_skills) is distinct from 1 or exists(select from unnest(p_skills) s where s is null or length(trim(s)) not between 2 and 70 or s~'[[:cntrl:]]')
 or not exists(select from academic.bank where author=auth.uid() and id=p_template and jsonb_array_length(questions)=cardinality(p_skills) for share)
 then return false;end if;
 if not coalesce(public.prepare_remedial_pair(p_class,p_template,p_final,p_rubric,p_duration,p_pass,p_until,p_before),false) then return false;end if;
 insert into academic.remedial_skills select p_class,n,trim(skill) from unnest(p_skills) with ordinality s(skill,n);
 return true;
end $$;
create function public.remedial_skill_report(p_view text,p_student uuid default null) returns jsonb
language sql stable security definer set search_path='' as $$
 with scoped as (
 select (j->>'id')::uuid cid,(j->>'student')::uuid learner,j
 from jsonb_array_elements(public.remedial_evaluations(p_view,p_student)) j
 where (j->>'difference') is not null and (p_view<>'teacher' or liveschool_internal.messaging_active(auth.uid(),array['teacher']))
 ), pairs as (
 select sc.cid,sc.learner,s.skill,(d->>'points')::numeric initial,(e->>'points')::numeric final,(d->>'maximum')::numeric maximum
 from scoped sc join academic.remedial_skills s on s.class_id=sc.cid
 join academic.releases a on a.attempt=(sc.j#>>'{initial,attempt}')::uuid and a.revision=(sc.j#>>'{initial,released}')::int
 join academic.releases b on b.attempt=(sc.j#>>'{final,attempt}')::uuid and b.revision=(sc.j#>>'{final,released}')::int
 cross join lateral jsonb_array_elements(a.details) d cross join lateral jsonb_array_elements(b.details) e
 where (d->>'ordinal')::int=s.ordinal and (e->>'ordinal')::int=s.ordinal and (d->>'maximum')::numeric=(e->>'maximum')::numeric
 and (d->>'maximum')::numeric>0)
 select coalesce(jsonb_agg(to_jsonb(summary) order by summary.skill),'[]'::jsonb) from (
 select cid,learner,skill,sum(initial) initial,sum(final) final,sum(maximum) maximum,
 round(100*(sum(final)-sum(initial))/sum(maximum),2) difference from pairs group by cid,learner,skill) summary
$$;
create function public.remedial_skill_map(p_class uuid) returns text[] language sql stable security definer set search_path='' as $$
 select array_agg(skill order by ordinal) from academic.remedial_skills s join public.remedial_classes c on c.id=s.class_id
 where s.class_id=p_class and ((c.teacher_id=auth.uid() and liveschool_internal.messaging_active(auth.uid(),array['teacher']))
 or (liveschool_internal.messaging_active(auth.uid(),array['admin']) and liveschool_internal.remedial_allowed('edit')))
$$;
revoke all on function public.remedial_skill_map(uuid),public.prepare_mapped_pair(uuid,uuid,uuid,text,int,numeric,timestamptz,timestamptz,text[]),public.remedial_skill_report(text,uuid) from public,anon;
grant execute on function public.remedial_skill_map(uuid),public.prepare_mapped_pair(uuid,uuid,uuid,text,int,numeric,timestamptz,timestamptz,text[]),public.remedial_skill_report(text,uuid) to authenticated;
commit;
