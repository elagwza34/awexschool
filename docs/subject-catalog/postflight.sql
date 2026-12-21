-- Read-only, after owner execution only.
begin read only;
select category,count(*) subjects,count(*) filter(where active) active from public.subjects group by category;
select public.subject_name_key(name),count(*) from public.subjects group by 1 having count(*)>1;
select g.stage_id,l.grade_id,l.school_system,count(*) filter(where branch<>'review') available,
 count(*) filter(where branch='review') awaiting_review
from public.grade_subjects l join public.grades g on g.id=l.grade_id
where academic_year=2026 group by 1,2,3 order by 1,2,3;
select r,has_function_privilege(r,'public.save_subject_catalog(text,int,jsonb,jsonb)','execute') can_save,
has_table_privilege(r,'public.grade_subjects','INSERT,UPDATE,DELETE') can_write
from unnest(array['anon','authenticated','service_role']) r;
select tgrelid::regclass,tgenabled from pg_trigger where tgname='validate_subject_selection';
select relname,relrowsecurity from pg_class where oid in ('public.grade_subjects'::regclass,'public.subjects'::regclass);
select count(*) unresolved_existing_courses from public.courses c join public.subjects s on s.id=c.subject_id
where s.category='school' and not exists(select from public.grade_subjects g where g.subject_id=c.subject_id
 and g.grade_id=c.grade_id and g.school_system=c.track and academic_year=2026 and branch<>'review');
commit;
