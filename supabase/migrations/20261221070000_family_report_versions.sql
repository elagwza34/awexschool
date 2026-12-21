begin;
set local lock_timeout='3s';
set local statement_timeout='25s';
create table liveschool_internal.family_report_versions(
 id uuid primary key default gen_random_uuid(),student uuid not null references public.profiles(user_id),
 period date not null check(extract(day from period)=1),version integer not null check(version>0),
 previous uuid references liveschool_internal.family_report_versions(id),
 issued timestamptz not null default clock_timestamp(),payload jsonb not null,
 unique(student,period,version)
);
create table liveschool_internal.family_report_schedule(
 id bigint generated always as identity primary key,reviewer uuid not null,
 every_months integer not null check(every_months>=0),starts date not null,created_at timestamptz not null default clock_timestamp()
);
alter table liveschool_internal.family_report_versions enable row level security;
alter table liveschool_internal.family_report_schedule enable row level security;
revoke all on liveschool_internal.family_report_versions,liveschool_internal.family_report_schedule from public,anon,authenticated,service_role;

create function liveschool_internal.issue_family_month(s uuid,m date)
returns uuid language plpgsql security definer set search_path='' as $$
declare last_report liveschool_internal.family_report_versions; result uuid; body jsonb;
 from_at timestamptz:=m::timestamp at time zone 'Africa/Cairo';
 until_at timestamptz:=(m+interval '1 month') at time zone 'Africa/Cairo';
begin
 if m is null or extract(day from m)<>1 or from_at>now() or
   liveschool_internal.messaging_active(s,array['student']) is not true then return null; end if;
 perform pg_advisory_xact_lock(hashtextextended('report:'||s::text||m::text,0));
 select * into last_report from liveschool_internal.family_report_versions where student=s and period=m order by version desc limit 1;
 select jsonb_build_object(
 'grades',coalesce((select jsonb_agg(jsonb_build_object('title',v.title,'date',r.at,'score',r.score,'maximum',r.maximum)
   order by r.at,a.id)
   from academic.attempts a join academic.versions v on v.id=a.version
   join lateral (select * from academic.releases where attempt=a.id order by revision desc limit 1) r on true
   where a.student=s and (select min(first_issue.at) from academic.releases first_issue where first_issue.attempt=a.id)
      >=from_at and (select min(first_issue.at) from academic.releases first_issue where first_issue.attempt=a.id)<until_at),'[]'::jsonb),
 'attendance',coalesce((select jsonb_agg(to_jsonb(q) order by q.service)
 from (select coalesce(g.id,c.id) service,coalesce(g.name,c.name) title,
 count(*) filter(where t.teacher_reviewed_at is not null and t.status='present') present,
 count(*) filter(where t.teacher_reviewed_at is not null and t.status='late') late,
 count(*) filter(where t.teacher_reviewed_at is not null and t.status='absent') absent,
 count(*) filter(where t.status='excused') excused,
 count(*) filter(where t.teacher_reviewed_at is null and t.status is distinct from 'excused') pending
 from public.session_roster_entries e join public.class_sessions h on h.id=e.session_id
 left join public.learning_groups g on g.id=h.group_id
 left join public.remedial_classes c on c.id=h.remedial_class_id
 left join public.session_attendance t on t.session_id=e.session_id and t.student_id=e.student_id
 where e.student_id=s and h.starts_at>=from_at and h.starts_at<until_at and h.status='completed'
 and (e.enrolled_at is null or e.enrolled_at<=h.starts_at) and coalesce(g.id,c.id) is not null group by 1,2) q),'[]'::jsonb))
 into body;
 if last_report.payload=body then return last_report.id; end if;
 if last_report.id is null and body='{"attendance":[],"grades":[]}'::jsonb then return null; end if;
 insert into liveschool_internal.family_report_versions(student,period,version,previous,payload)
 values(s,m,coalesce(last_report.version,0)+1,last_report.id,body) returning id into result;
 perform liveschool_internal.notify_learner(s,'academic_update','family-report:'||result::text,s);
 return result;
end $$;

create function public.family_month_archive(p_student uuid,p_month date,p_issue boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if liveschool_internal.scoped_family('reports,assessments,attendance',auth.uid(),p_student) is not true
 or p_month is null or extract(day from p_month)<>1 or p_month>(now() at time zone 'Africa/Cairo')::date then return null;end if;
 if p_issue then perform liveschool_internal.issue_family_month(p_student,p_month);end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('id',id,'previous',previous,'version',version,'issued',issued,'data',payload)
   order by version desc),'[]') from liveschool_internal.family_report_versions where student=p_student and period=p_month);
end $$;

create function liveschool_internal.run_family_reports()
returns void language plpgsql security definer set search_path='' as $$
declare cfg liveschool_internal.family_report_schedule; m date:=date_trunc('month',now() at time zone 'Africa/Cairo')::date; item record;
begin
 if not pg_try_advisory_xact_lock(hashtextextended('family-reports-worker',0)) then return;end if;
 select * into cfg from liveschool_internal.family_report_schedule order by id desc limit 1;
 if not found or cfg.every_months=0 then return;end if;
 for item in
   select distinct v.student,v.period from liveschool_internal.family_report_versions v
   union
   select distinct g.student_id,months.d::date from public.guardian_links g
   cross join generate_series(cfg.starts::timestamp,m-interval '1 month',interval '1 month') months(d)
   where liveschool_internal.scoped_family('reports,assessments,attendance',g.guardian_id,g.student_id)
    and (extract(year from age(m,cfg.starts))*12+extract(month from age(m,cfg.starts)))::int%cfg.every_months=0
   order by 1,2
 loop
   perform liveschool_internal.issue_family_month(item.student,item.period);
 end loop;
end $$;
create function public.family_report_settings(p_months integer default null)
returns integer language plpgsql security definer set search_path='' as $$
declare current_value integer;
begin
 if liveschool_internal.messaging_active(auth.uid(),array['admin']) is not true then return null;end if;
 perform pg_advisory_xact_lock(hashtextextended('family-reports-worker',0));
 select every_months into current_value from liveschool_internal.family_report_schedule order by id desc limit 1;
 if p_months is null or p_months=coalesce(current_value,0) then return coalesce(current_value,0);end if;
 if p_months<0 then return null;end if;
 if p_months>0 then
   perform cron.schedule('liveschool-family-reports-v2','30 3 * * *','select liveschool_internal.run_family_reports()');
 else
   perform cron.unschedule('liveschool-family-reports-v2');
 end if;
 insert into liveschool_internal.family_report_schedule(reviewer,every_months,starts)
 values(auth.uid(),p_months,date_trunc('month',now() at time zone 'Africa/Cairo')::date);
 return p_months;
end $$;
revoke all on function liveschool_internal.issue_family_month(uuid,date),liveschool_internal.run_family_reports(),
 public.family_month_archive(uuid,date,boolean),public.family_report_settings(integer)
 from public,anon,authenticated,service_role;
grant execute on function public.family_month_archive(uuid,date,boolean),public.family_report_settings(integer) to authenticated;
notify pgrst,'reload schema';
commit;
