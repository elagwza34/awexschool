-- Owner execution only. Egypt, 2026/27. Run the entire file in SQL Editor.
begin;
set local lock_timeout='5s';
set local statement_timeout='45s';
lock table public.subjects in share row exclusive mode;
create temporary table catalog_before on commit drop as
 select id,name,image_path from public.subjects;

alter table public.subjects
 add column if not exists subject_code text,
 add column if not exists name_en text,
 add column if not exists description text,
 add column if not exists category text not null default 'custom' check(category in ('school','extra','custom')),
 add column if not exists languages text[] not null default '{ar}' check(cardinality(languages)>0 and languages <@ array['ar','en','fr','de']),
 add column if not exists position integer not null default 1000 check(position>=0),
 add column if not exists active boolean not null default true,
 add column if not exists catalog_revision integer not null default 0;
create unique index if not exists subjects_unique_code on public.subjects(subject_code);
create or replace function public.subject_name_key(v text) returns text
language sql immutable strict set search_path=pg_catalog as $$
 select regexp_replace(translate(lower(v),'إأآىة','ااايه'),'[[:space:]ـًٌٍَُِّْ]+','','g')
$$;
create unique index if not exists subjects_unique_normalized on public.subjects(public.subject_name_key(name));
create table if not exists public.grade_subjects(
 subject_id text not null references public.subjects(id) on delete restrict,
 grade_id text not null references public.grades(id) on delete restrict,
 academic_year smallint not null check(academic_year between 2000 and 2200),
 school_system text not null check(school_system in ('arabic','languages')),
 branch text not null default 'common' check(branch in ('common','science','math','literary','language-option','review')),
 primary key(subject_id,grade_id,academic_year,school_system,branch)
);
create index if not exists grade_subjects_grade on public.grade_subjects(grade_id,academic_year,school_system);
alter table public.grade_subjects enable row level security;
revoke all on public.grade_subjects from public, anon, authenticated;
grant select on public.grade_subjects to anon, authenticated;
grant select,insert,update,delete on public.grade_subjects to service_role;
do $$ begin
 if not exists(select from pg_policies where schemaname='public' and tablename='grade_subjects' and policyname='Read available grade subjects') then
 create policy "Read available grade subjects" on public.grade_subjects for select to anon,authenticated
 using(branch <> 'review' and exists(select from public.subjects s where s.id=subject_id and s.active));
 end if;
end $$;

create temporary table catalog_seed(code text primary key, ar text, en text, levels text, langs text[], pos int) on commit drop;
insert into catalog_seed values
 ('arabic','اللغة العربية','Arabic','KPB123','{ar}',10),
 ('english','اللغة الإنجليزية','English','KPB123','{en}',20),
 ('math','الرياضيات','Mathematics','PB12','{ar,en}',30),
 ('discover','اكتشف (Discover)','Discover','','{ar}',40),
 ('activities','المهارات والأنشطة','Skills and Activities','','{ar}',50),
 ('science','العلوم','Science','UB','{ar,en}',60),
 ('social-studies','الدراسات الاجتماعية','Social Studies','UB','{ar}',70),
 ('religion','التربية الدينية','Religious Education','PB123','{ar}',80),
 ('ict','تكنولوجيا المعلومات والاتصالات','Information and Communication Technology','U','{ar}',90),
 ('vocational','المهارات المهنية','Vocational Skills','','{ar}',100),
 ('connect-plus','المستوى الرفيع (Connect Plus)','Connect Plus','','{en}',110),
 ('computing','الحاسب الآلي وتكنولوجيا المعلومات','Computing and Information Technology','B','{ar}',120),
 ('french','اللغة الفرنسية','French','B123','{fr}',130),
 ('german','اللغة الألمانية','German','123','{de}',140),
 ('pure-math','الرياضيات البحتة','Pure Mathematics','23','{ar,en}',150),
 ('applied-math','الرياضيات التطبيقية','Applied Mathematics','23','{ar,en}',160),
 ('physics','الفيزياء','Physics','23','{ar,en}',170),
 ('chemistry','الكيمياء','Chemistry','23','{ar,en}',180),
 ('biology','الأحياء','Biology','3','{ar,en}',190),
 ('integrated-science','العلوم المتكاملة','Integrated Science','1','{ar,en}',200),
 ('history','التاريخ','History','123','{ar}',210),
 ('geography','الجغرافيا','Geography','23','{ar}',220),
 ('philosophy','الفلسفة والمنطق','Philosophy and Logic','1','{ar}',230),
 ('psychology','علم النفس والاجتماع','Psychology and Sociology','2','{ar}',240),
 ('statistics','الإحصاء','Statistics','3','{ar,en}',250),
 ('national','التربية الوطنية','National Education','3','{ar}',260),
 ('programming-ai','البرمجة والذكاء الاصطناعي','Programming and AI','1','{ar}',270),
 ('arabic-foundation','تأسيس اللغة العربية','Arabic Foundations','X','{ar}',280),
 ('english-foundation','تأسيس اللغة الإنجليزية','English Foundations','X','{en}',290),
 ('conversation','المحادثة باللغة الإنجليزية','English Conversation','X','{en}',300),
 ('math-foundation','تأسيس الرياضيات','Math Foundations','X','{ar}',310),
 ('quran','تحفيظ القرآن الكريم','Quran Memorization','X','{ar}',320),
 ('tajweed','التجويد','Tajweed','X','{ar}',330),
 ('kids-coding','البرمجة للأطفال','Coding for Kids','X','{ar}',340),
 ('robotics','الروبوتات','Robotics','X','{ar}',350),
 ('mental-math','الحساب الذهني','Mental Arithmetic','X','{ar}',360);

do $$
declare r record; sid text;
begin
 for r in select * from catalog_seed order by pos loop
   -- A recognized code is authoritative after an administrator edits or deactivates a row.
   if exists(select from public.subjects where subject_code=r.code) then continue; end if;
   select id into sid from public.subjects where public.subject_name_key(name)=public.subject_name_key(r.ar);
   if sid is null then
     sid:='eg-'||r.code;
     insert into public.subjects(id,name) values(sid,r.ar);
   end if;
   update public.subjects set subject_code=r.code,name_en=coalesce(name_en,r.en),
     category=case when r.levels='X' then 'extra' else 'school' end,
     languages=r.langs,position=r.pos
   where id=sid and subject_code is null and catalog_revision=0;
   if not found then raise exception 'Ambiguous match for %',r.code; end if;
   insert into public.grade_subjects(subject_id,grade_id,academic_year,school_system,branch)
   select sid,g,2026,sys,
    case when r.code in ('french','german') then 'language-option'
     when g in ('secondary-2','secondary-3') and r.code not in ('arabic','english','religion','national') then 'review'
     else 'common' end
   from unnest(array['kindergarten-1','kindergarten-2','primary-1','primary-2','primary-3','primary-4','primary-5','primary-6','preparatory-1','preparatory-2','preparatory-3','secondary-1','secondary-2','secondary-3']) g
   cross join unnest(array['arabic','languages']) sys
   where (g like 'kindergarten-%' and r.levels like '%K%')
     or (g like 'primary-%' and (r.levels like '%P%' or (r.levels like '%U%' and right(g,1) in ('4','5','6'))))
     or (g like 'preparatory-%' and r.levels like '%B%')
     or (g like 'secondary-%' and strpos(r.levels,right(g,1))>0)
   on conflict do nothing;
 end loop;
 if exists(select * from catalog_before except select id,name,image_path from public.subjects) then raise exception 'Original records changed'; end if;
 if (select count(*) from public.subjects s join catalog_seed c on c.code=s.subject_code)<>36 then raise exception 'Catalog incomplete'; end if;
end $$;

-- Service-only, called after the server has authenticated an active administrator.
create or replace function public.save_subject_catalog(p_id text,p_revision int,p_item jsonb,p_links jsonb)
returns void language plpgsql security invoker set search_path=pg_catalog as $$
begin
 if p_id is null or length(trim(p_item->>'name')) not between 2 and 80 or
    jsonb_typeof(p_links) is distinct from 'array' then raise exception 'Invalid subject'; end if;
 if p_revision=-1 then
   insert into public.subjects(id,name,subject_code) values(p_id,trim(p_item->>'name'),'custom-'||p_id);
 end if;
 update public.subjects set name=trim(p_item->>'name'), name_en=nullif(trim(p_item->>'name_en'),''),
   description=nullif(trim(p_item->>'description'),''), image_path=nullif(p_item->>'image_path',''),
   active=(p_item->>'active')::boolean, position=(p_item->>'position')::int,
   category=p_item->>'category', languages=array(select distinct jsonb_array_elements_text(p_item->'languages')),
   catalog_revision=catalog_revision+1
 where id=p_id and catalog_revision=greatest(p_revision,0);
 if not found then raise exception 'Stale subject' using errcode='40001'; end if;
 -- Only the edited academic year is replaced. Other years and subscriptions are unaffected.
 delete from public.grade_subjects where subject_id=p_id and academic_year=2026;
 insert into public.grade_subjects(subject_id,grade_id,school_system,branch,academic_year)
 select p_id,x.grade_id,x.school_system,x.branch,2026
 from jsonb_to_recordset(p_links) x(grade_id text,school_system text,branch text);
end $$;
revoke all on function public.save_subject_catalog(text,int,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.save_subject_catalog(text,int,jsonb,jsonb) to service_role;

-- New choices only. Never re-evaluate existing rights on unrelated updates.
create or replace function public.validate_catalog_choice() returns trigger
language plpgsql security invoker set search_path=pg_catalog as $$
declare sid text; gid text; sys text; cat text;
begin
 if tg_table_schema='liveschool_internal' then
   sid:=new.subject; gid:=new.grade;
 else
   sid:=new.subject_id; gid:=new.grade_id;
   if tg_table_name='courses' then sys:=new.track; end if;
 end if;
 if tg_op='UPDATE' then
   if tg_table_schema='liveschool_internal' then
     if (old.subject,old.grade) is not distinct from (sid,gid) then return new; end if;
   elsif (old.subject_id,old.grade_id) is not distinct from (sid,gid) and
     (to_jsonb(old)->>'track') is not distinct from (to_jsonb(new)->>'track') then return new;
   end if;
 end if;
 if sid is null then return new; end if;
 select category into cat from public.subjects where id=sid and active;
 if not found then raise exception 'Inactive or unknown subject' using errcode='23514'; end if;
 if cat='custom' and not exists(select from public.grade_subjects where subject_id=sid and academic_year=2026) then return new; end if;
 if gid is not null and not exists(
   select from public.grade_subjects where subject_id=sid and grade_id=gid and academic_year=2026
    and branch<>'review' and (sys is null or school_system=sys)
 ) then raise exception 'Subject unavailable for selected grade and system' using errcode='23514'; end if;
 return new;
end $$;
revoke all on function public.validate_catalog_choice() from public,anon,authenticated;
create or replace trigger validate_subject_selection before insert or update of grade_id,subject_id,track
 on public.courses for each row execute function public.validate_catalog_choice();
create or replace trigger validate_subject_selection before insert or update of grade_id,subject_id
 on public.remedial_classes for each row execute function public.validate_catalog_choice();
create or replace trigger validate_subject_selection before insert or update of grade,subject
 on liveschool_internal.specializations for each row execute function public.validate_catalog_choice();

select (select count(*) from catalog_before) as before_count,
 count(*)-(select count(*) from catalog_before) as inserted, count(*) as total,
 count(*) filter(where active) as active,
 (select count(*) from public.grade_subjects where academic_year=2026) as links,
 (select count(*) from public.grade_subjects where academic_year=2026 and branch='review') as pending
 from public.subjects;
notify pgrst,'reload schema';
commit;
