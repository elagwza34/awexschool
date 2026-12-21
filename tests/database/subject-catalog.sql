-- Disposable cluster only. This fixture requires a fresh database.
create role anon;
create role authenticated;
create role service_role bypassrls;
create table public.grades(id text primary key,stage_id text not null);
insert into grades select stage||'-'||n,stage from (values ('kindergarten',2),('primary',6),('preparatory',3),('secondary',3)) s(stage,num) cross join lateral generate_series(1,num) n;
create table public.subjects(id text primary key,name text not null,image_path text);
alter table subjects enable row level security;
create policy original_read on subjects for select using(true);
grant select on subjects to anon,authenticated;
grant all on subjects to service_role;
insert into subjects(id,name,image_path) values
 ('math','الرياضيات','original'),('english','اللغة الإنجليزية',null),('arabic','اللغة العربية',null),
 ('physics','الفيزياء',null),('history','التاريخ',null),('science','العلوم',null),
 ('local1','الدراسات الإجتماعيه',null),('local2','الاحياء',null),('local3','الكيمياء',null),
 ('custom1','Html & CSS',null),('custom2','الجيولوجيا',null);
create schema liveschool_internal;
create table liveschool_internal.specializations(subject text,grade text);
create table public.courses(grade_id text,subject_id text,track text);
create table public.remedial_classes(grade_id text,subject_id text);
create table existing_courses(subject_id text references subjects(id));
insert into existing_courses values ('local1'),('math');
\ir ../../supabase/migrations/20261221010000_subject_catalog.sql
create temp table snapshot as select * from grade_subjects;
\ir ../../docs/subject-catalog/postflight.sql
do $$ begin
 assert (select count(*) from snapshot)=196;
 assert (select count(*) from snapshot where branch='review')=32;
 assert (select count(distinct grade_id) from snapshot)=14;
 assert (select count(*) from subjects where category='school')=27;
end $$;
\ir ../../supabase/migrations/20261221010000_subject_catalog.sql
do $$ begin
 assert (select count(*) from subjects)=38;
 assert (select count(*) from subjects where category='extra')=9;
 assert (select count(*) from grade_subjects)=(select count(*) from snapshot);
 assert not exists(table snapshot except table grade_subjects);
 assert (select image_path='original' from subjects where id='math');
 assert (select subject_code='social-studies' from subjects where id='local1');
 assert (select count(*) from existing_courses)=2;
 assert not exists(select from grade_subjects where grade_id='primary-3' and subject_id='science');
 assert exists(select from grade_subjects where grade_id='primary-4' and subject_id='science');
 assert not has_function_privilege('authenticated','save_subject_catalog(text,int,jsonb,jsonb)','EXECUTE');
 assert not has_table_privilege('anon','grade_subjects','INSERT');
 assert not has_table_privilege('authenticated','grade_subjects','UPDATE');
 begin insert into subjects(id,name) values ('double','الأحياء'); raise exception 'duplicate'; exception when unique_violation then null; end;
end $$;
insert into courses values('primary-4','science','arabic');
insert into remedial_classes values('primary-5','science');
insert into liveschool_internal.specializations values('science','primary-4');
do $$ begin
 begin insert into courses values('primary-1','science','languages'); raise exception 'wrong course'; exception when check_violation then null; end;
 begin insert into remedial_classes values('primary-2','science'); raise exception 'wrong class'; exception when check_violation then null; end;
 begin insert into liveschool_internal.specializations values('physics','primary-1'); raise exception 'wrong specialization'; exception when check_violation then null; end;
end $$;
set role service_role;
select public.save_subject_catalog('math',0,'{"name":"الرياضيات","languages":["ar"],"category":"school","active":false,"position":1,"image_path":"original"}','[{"grade_id":"primary-1","school_system":"arabic","branch":"common"}]');
reset role;
\ir ../../supabase/migrations/20261221010000_subject_catalog.sql
do $$ begin
 assert (select count(*) from grade_subjects where subject_id='math')=1;
 assert (select not active from subjects where id='math');
end $$;
set role authenticated;
do $$ begin
 assert not exists(select from grade_subjects where subject_id='math' or branch='review');
 assert exists(select from grade_subjects where subject_id='science');
end $$;
reset role;
select grade_id,string_agg(s.subject_code,',' order by s.position) filter(where branch<>'review') available,string_agg(s.subject_code,',' order by s.position) filter(where branch='review') review from snapshot join subjects s on s.id=subject_id where school_system='arabic' group by grade_id order by 1;
\echo PASS catalog
