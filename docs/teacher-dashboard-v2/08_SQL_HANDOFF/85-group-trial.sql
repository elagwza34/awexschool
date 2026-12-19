begin;
set local lock_timeout='2s';
set local statement_timeout='8s';
do $$
declare target uuid; before_row jsonb;
begin
 select g.id,to_jsonb(g) into strict target,before_row from public.learning_groups g join public.courses c on c.id=g.course_id where g.active and not liveschool_internal.qualified(g.teacher_id,c.grade_id,c.subject_id) and md5(to_jsonb(g)::text)='676aff8e45cc537249490ead52f8a2a0' for update of g;
 if exists(select from academic.versions where state<>'draft' and roster_frozen_at is null and closes_at<=clock_timestamp()+interval '15 seconds')
 or exists(select from public.course_enrollments where course_id=(before_row->>'course_id')::uuid)
 or exists(select from public.group_members where group_id=target)
 or exists(select from public.group_join_requests where group_id=target)
 or exists(select from public.course_assignments where group_id=target)
 or exists(select from public.class_sessions where group_id=target)
 or exists(select from finance.group_allocations where group_id=target)
 or exists(select from finance.offers where group_id=target)
 or exists(select from finance.orders where group_id=target)
 or exists(select from finance.entitlements where group_id=target)
 or exists(select from finance.postings where group_id=target)
 or exists(select from finance.legacy_access where group_id=target)
 or exists(select from finance.expenses where group_id=target)
 or exists(select from finance.agreements where group_id=target)
 then raise exception 'Dependencies changed'; end if;
 update public.learning_groups set active=false where id=target and active;
 if not found or not exists(select from public.learning_groups g where g.id=target and to_jsonb(g)=before_row||'{"active":false}'::jsonb) then raise exception 'Unexpected result';end if;
 begin
   update public.learning_groups set active=true where id=target;
   raise exception 'Missing reactivation guard';
 exception when insufficient_privilege then null;end;
end $$;
rollback;
select count(*) as original from public.learning_groups g join public.courses c on c.id=g.course_id where g.active and not liveschool_internal.qualified(g.teacher_id,c.grade_id,c.subject_id) and md5(to_jsonb(g)::text)='676aff8e45cc537249490ead52f8a2a0';
