begin;
set local lock_timeout='2s';
set local statement_timeout='12s';
-- Keep existing report scope and date windows. A provisional mark is not official.
do $patch$
declare def text;
begin
 select pg_get_functiondef(oid) into strict def from pg_proc
 where oid='public.teacher_service_report(uuid,uuid,date,date)'::regprocedure
 and md5(replace(prosrc,chr(13),''))='139c7569ad4df7fc9a2a80bbb33f5134';
 def:=replace(def,'join public.session_roster_entries r on r.session_id=s.id',
   'join public.session_roster_entries r on r.session_id=s.id and (r.enrolled_at is null or r.enrolled_at<=s.starts_at)');
 def:=replace(def,'select r.student_id,a.status from public.class_sessions',
   'select r.student_id,case when a.status=''excused'' or a.teacher_reviewed_at is not null then a.status end status from public.class_sessions');
 def:=replace(def,'''absent'',attendance.absent,','''absent'',attendance.absent,''excused'',attendance.excused,');
 def:=replace(def,'count(*) filter(where status=''absent'') absent',
   'count(*) filter(where status=''absent'') absent,count(*) filter(where status=''excused'') excused');
 if position('r.enrolled_at<=s.starts_at' in def)=0 or position('a.teacher_reviewed_at' in def)=0 or position('attendance.excused' in def)=0 then raise exception 'Teacher report drift';end if;
 execute def;

 select pg_get_functiondef(oid) into strict def from pg_proc
 where oid='public.reporting_activity(date,date,uuid,uuid,text,text,uuid,text)'::regprocedure
 and md5(replace(prosrc,chr(13),''))='2d855be80b47c7acc7a6bac556b2af0b';
 def:=replace(def,'join public.session_roster_entries r on r.session_id = s.id',
   'join public.session_roster_entries r on r.session_id = s.id and (r.enrolled_at is null or r.enrolled_at<=s.starts_at)');
 def:=replace(def,'coalesce(a.status, ''unmarked'')',
   'coalesce(case when a.status=''excused'' or a.teacher_reviewed_at is not null then a.status end, ''unmarked'')');
 if position('r.enrolled_at<=s.starts_at' in def)=0 or position('a.teacher_reviewed_at' in def)=0 then raise exception 'Admin report drift';end if;
 execute def;
end $patch$;
commit;
