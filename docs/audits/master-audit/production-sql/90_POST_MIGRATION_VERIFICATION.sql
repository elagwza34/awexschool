begin read only;

select p.oid::regprocedure as routine, p.prosecdef as security_definer,
       p.provolatile as volatility, p.proconfig as session_configuration
from pg_proc p
where p.oid in (
  to_regprocedure('public.reporting_activity(date,date,uuid,uuid,text,text,uuid,text)'),
  to_regprocedure('liveschool_internal.guard_assignment_submission_archive()')
);
select tgname, tgenabled
from pg_trigger
where tgrelid = 'public.course_assignment_submissions'::regclass
  and tgname = 'guard_assignment_submission_archive';
rollback;
