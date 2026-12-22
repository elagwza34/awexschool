begin;
set local lock_timeout='3s';
set local statement_timeout='20s';
lock table public.chat_threads in access exclusive mode;
do $check$
declare r record;
begin
 if current_setting('server_version_num')::int<150000 or
    to_regclass('public.chat_academic_scope') is null then raise exception 'Unexpected chat schema';end if;
 for r in select * from (values
 ('liveschool_internal.messaging_member(uuid,uuid)','51564285a62cc7224dbe66c9460c9aca'),
 ('public.messaging_contact_list()','d38836936b1e3435d33b079908a3011d'),
 ('public.messaging_thread_list()','72d68458102fab10e1a70f6dd9e6300d'),
 ('public.open_message_thread(text,uuid,uuid)','3412403fe77981e715d6f03adc136df0')
 ) as existing(signature,expected) loop
  if (select md5(replace(prosrc,chr(13),'')) from pg_proc where oid=r.signature::regprocedure)
    is distinct from r.expected then raise exception 'Incompatible messaging function %',r.signature;end if;
 end loop;
end $check$;

-- Never infer a child for an existing guardian conversation, even after a later role change.
create table liveschool_internal.unassigned_guardian_threads(
 thread_id uuid primary key references public.chat_threads(id)
);
alter table liveschool_internal.unassigned_guardian_threads enable row level security;
revoke all on liveschool_internal.unassigned_guardian_threads from public,anon,authenticated,service_role;
insert into liveschool_internal.unassigned_guardian_threads
 select t.id from public.chat_threads t where t.kind='academic' and
 (exists(select from public.account_roles r where r.user_id=t.requester_id and r.role_code='parent')
 or not exists(select from public.account_roles r where r.user_id=t.requester_id and r.role_code='student'));

alter table public.chat_threads add column guardian_student uuid references public.profiles(user_id),
 add constraint guardian_academic_only check (guardian_student is null or
  (kind='academic' and guardian_student<>requester_id and guardian_student<>counterpart_id));
-- Preserve uniqueness of student threads, including the null discriminator.
create unique index chat_academic_child_scope on public.chat_threads
 (course_id,requester_id,counterpart_id,guardian_student) nulls not distinct where kind='academic';
drop index public.chat_academic_scope;

create function liveschool_internal.guardian_chat_allowed(g uuid,s uuid,t uuid,c uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select g<>s and g<>t and t<>s and liveschool_internal.messaging_active(g,array['parent'])
  and liveschool_internal.scoped_family('communication',g,s)
  and liveschool_internal.messaging_active(s,array['student'])
  and liveschool_internal.messaging_academic(s,t,c)
$$;
revoke all on function liveschool_internal.guardian_chat_allowed(uuid,uuid,uuid,uuid) from public,anon,authenticated,service_role;


CREATE OR REPLACE FUNCTION liveschool_internal.messaging_member(p_thread uuid, p_user uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.chat_threads t
    where t.id = p_thread and case t.kind
      when 'academic' then p_user in (t.requester_id,t.counterpart_id)
        and not exists(select from liveschool_internal.unassigned_guardian_threads legacy where legacy.thread_id=t.id)
        and case when t.guardian_student is null then
          liveschool_internal.messaging_active(t.requester_id,array['student'])
          and liveschool_internal.messaging_academic(t.requester_id,t.counterpart_id,t.course_id)
        else liveschool_internal.guardian_chat_allowed(t.requester_id,t.guardian_student,t.counterpart_id,t.course_id) end
      when 'group' then exists (
        select 1 from public.learning_groups g where g.id = t.group_id and g.active and (
          (g.teacher_id = p_user and liveschool_internal.messaging_active(p_user,array['teacher']))
          or (liveschool_internal.messaging_active(p_user,array['student'])
            and finance.access_allowed(p_user,g.course_id,g.id) and exists (
            select 1 from public.group_members m where m.group_id = g.id and m.student_id = p_user
          ))
        )
      )
      when 'remedial' then liveschool_internal.remedial_chat_member(t.remedial_class_id,p_user)
      when 'administration' then liveschool_internal.messaging_active(t.requester_id,array['student','teacher','parent'])
        and (p_user = t.requester_id or (p_user = t.counterpart_id
          and liveschool_internal.messaging_active(p_user,array['admin'])))
      else false end
  );
$function$;

CREATE OR REPLACE FUNCTION public.messaging_contact_list()
 RETURNS TABLE(kind text, scope uuid, counterpart uuid, title text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with actor as (select auth.uid() as id),
  academic as (
    select c.id,c.teacher_id,e.student_id,c.title
    from public.courses c join public.course_enrollments e on e.course_id=c.id
    where c.status='published' and e.status='active' and c.teacher_id is not null
    union
    select c.id,g.teacher_id,e.student_id,c.title
    from public.courses c join public.course_enrollments e on e.course_id=c.id
    join public.learning_groups g on g.course_id=c.id and g.active
    join public.group_members m on m.group_id=g.id and m.student_id=e.student_id
    where c.status='published' and e.status='active'
  ), pairs as (
    select a.*, a.student_id as learner from academic a
    union
    select a.*, g.guardian_id from academic a join liveschool_internal.scoped_links('communication') g on g.student_id=a.student_id
  )
  select distinct case when p.learner=p.student_id then 'academic' else 'guardian:'||p.student_id::text end,
    p.id,other.id,pr.display_name || ' · ' || p.title ||
    case when p.learner=p.student_id then '' else ' · '||child.display_name end
  from pairs p cross join actor
  cross join lateral (select case when p.learner=actor.id then p.teacher_id else p.learner end as id) other
  join public.profiles pr on pr.user_id=other.id join public.profiles child on child.user_id=p.student_id
  where actor.id in (p.teacher_id,p.learner) and p.teacher_id<>p.learner
    and case when p.student_id=p.learner then liveschool_internal.messaging_academic(p.student_id,p.teacher_id,p.id)
     else liveschool_internal.guardian_chat_allowed(p.learner,p.student_id,p.teacher_id,p.id) end
  union all
  select 'group',g.id,null,g.name from public.learning_groups g cross join actor
  where g.active and ((g.teacher_id=actor.id and liveschool_internal.messaging_active(actor.id,array['teacher']))
    or (liveschool_internal.messaging_active(actor.id,array['student']) and exists (
      select 1 from public.group_members m where m.group_id=g.id and m.student_id=actor.id
    )));
$function$;

CREATE OR REPLACE FUNCTION public.messaging_thread_list()
 RETURNS TABLE(id uuid, title text, kind text, unread bigint, latest_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select t.id,
    case t.kind when 'remedial' then rc.name when 'group' then g.name when 'academic' then p.display_name || ' · ' || c.title || coalesce(' · ' || child.display_name,'')
      else coalesce(p.display_name,'الإدارة') end,
    t.kind,
    (select count(*) from public.chat_messages m
      where m.thread_id=t.id and liveschool_internal.message_visible(m.id) and m.sender_id<>auth.uid()
        and (seen.id is null or (m.created_at,m.id)>(seen.created_at,seen.id))),
    coalesce(latest.created_at,t.created_at)
  from public.chat_threads t
  left join public.remedial_classes rc on rc.id=t.remedial_class_id
  left join public.learning_groups g on g.id=t.group_id
  left join public.profiles child on child.user_id=t.guardian_student
  left join public.courses c on c.id=t.course_id
  left join public.profiles p on p.user_id=case when t.requester_id=auth.uid() then t.counterpart_id else t.requester_id end
  left join public.chat_participants r on r.thread_id=t.id and r.user_id=auth.uid()
  left join public.chat_messages seen on seen.id=r.last_read_message
  left join lateral (select m.created_at from public.chat_messages m where m.thread_id=t.id and liveschool_internal.message_visible(m.id)
    order by m.created_at desc,m.id desc limit 1) latest on true
  where liveschool_internal.messaging_can_read(t.id) or (t.kind in ('group','remedial') and latest.created_at is not null)
  order by coalesce(latest.created_at,t.created_at) desc,t.id;
$function$;

CREATE OR REPLACE FUNCTION public.open_message_thread(p_kind text, p_scope uuid, p_counterpart uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  actor uuid := auth.uid();
  thread uuid;
  learner uuid;
  teacher uuid;
  child uuid;
begin
  if not liveschool_internal.messaging_active(actor) then raise exception 'messaging_denied' using errcode = '42501'; end if;
  if p_kind ~ '^guardian:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    child:=substr(p_kind,10)::uuid;
    if liveschool_internal.guardian_chat_allowed(actor,child,p_counterpart,p_scope) then
      learner:=actor; teacher:=p_counterpart;
    elsif liveschool_internal.guardian_chat_allowed(p_counterpart,child,actor,p_scope) then
      learner:=p_counterpart; teacher:=actor;
    else raise insufficient_privilege; end if;
  elsif p_kind = 'academic' then
    if liveschool_internal.messaging_academic(actor,p_counterpart,p_scope) then
      learner := actor; teacher := p_counterpart;
    elsif liveschool_internal.messaging_academic(p_counterpart,actor,p_scope) then
      learner := p_counterpart; teacher := actor;
    else
      raise exception 'messaging_denied' using errcode = '42501';
    end if;
    if not liveschool_internal.messaging_active(learner,array['student']) then raise insufficient_privilege;end if;
  end if;
  if learner is not null then
    if learner = teacher then raise exception 'messaging_denied' using errcode = '42501'; end if;
    insert into public.chat_threads(kind,course_id,requester_id,counterpart_id,guardian_student)
      values ('academic',p_scope,learner,teacher,child)
      on conflict (course_id,requester_id,counterpart_id,guardian_student) where kind = 'academic' do nothing;
    select id into thread from public.chat_threads where kind='academic' and course_id=p_scope
      and requester_id=learner and counterpart_id=teacher and guardian_student is not distinct from child;
  elsif p_kind = 'group' then
    if not exists (
      select 1 from public.learning_groups g where g.id=p_scope and g.active and (
        (g.teacher_id=actor and liveschool_internal.messaging_active(actor,array['teacher']))
        or (liveschool_internal.messaging_active(actor,array['student']) and exists (
          select 1 from public.group_members m where m.group_id=g.id and m.student_id=actor
        ))
      )
    ) then raise exception 'messaging_denied' using errcode = '42501'; end if;
    insert into public.chat_threads(group_id) values (p_scope) on conflict (group_id) do nothing;
    select id into thread from public.chat_threads where group_id=p_scope;
  elsif p_kind = 'administration' and p_scope is null and p_counterpart is null
    and liveschool_internal.messaging_active(actor,array['student','teacher','parent']) then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(actor::text || ':administration',0));
    select id into thread from public.chat_threads where kind='administration' and requester_id=actor
      and not liveschool_internal.messaging_active(counterpart_id,array['admin'])
      order by created_at desc,id desc limit 1;
    if found then return thread; end if;
    if (select count(*) from public.chat_threads where kind='administration' and requester_id=actor
        and created_at > clock_timestamp()-interval '1 day') >= 3 then
      raise exception 'messaging_rate_limit' using errcode = 'P0001';
    end if;
    insert into public.chat_threads(kind,requester_id) values ('administration',actor) returning id into thread;
  else
    raise exception 'messaging_denied' using errcode = '42501';
  end if;
  if not liveschool_internal.messaging_member(thread,actor) then raise exception 'messaging_denied' using errcode = '42501'; end if;
  return thread;
end;
$function$;

notify pgrst,'reload schema';
commit;
