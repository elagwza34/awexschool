begin;
create table public.session_meetings (
  session_id uuid primary key references public.class_sessions(id),
  join_url text not null check (char_length(join_url) <= 500 and (
    join_url ~ '^https://meet[.]google[.]com/[a-z]{3}-[a-z]{4}-[a-z]{3}$'
    or join_url ~ '^https://([a-z0-9-]+[.])?zoom[.]us/j/[0-9]{9,11}([?]pwd=[A-Za-z0-9_-]{1,128})?$'
  ))
);
alter table public.session_meetings enable row level security;
revoke all on public.session_meetings from public,anon,authenticated,service_role;

create function public.manage_class_session_with_meeting(
  p_session uuid,p_group uuid,p_teacher uuid,p_title text,p_starts_at timestamptz,p_duration integer,p_cancel boolean,p_join_url text
)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
  result := public.manage_class_session(p_session,p_group,p_teacher,p_title,p_starts_at,p_duration,p_cancel);
  if not p_cancel and p_join_url is not null then
    insert into public.session_meetings(session_id,join_url) values(result,p_join_url)
      on conflict(session_id) do update set join_url=excluded.join_url;
  end if;
  return result;
end;
$$;

create function public.class_session_join_url(p_session uuid)
returns text language sql stable security definer set search_path='' as $$
  select m.join_url from public.session_meetings m
    join public.class_sessions s on s.id=m.session_id
    join public.learning_groups g on g.id=s.group_id and g.active and g.teacher_id=s.teacher_id
  where s.id=p_session and s.status='scheduled'
    and statement_timestamp() >= s.starts_at and statement_timestamp() < s.ends_at
    and ((s.teacher_id=auth.uid() and liveschool_internal.messaging_active(auth.uid(),array['teacher']))
      or (liveschool_internal.messaging_active(auth.uid(),array['student'])
        and exists(select 1 from public.group_members gm where gm.group_id=g.id and gm.student_id=auth.uid())
        and exists(select 1 from public.session_roster_entries r where r.session_id=s.id and r.student_id=auth.uid())));
$$;

revoke all on function public.manage_class_session_with_meeting(uuid,uuid,uuid,text,timestamptz,integer,boolean,text),
  public.class_session_join_url(uuid) from public,anon,service_role;
grant execute on function public.manage_class_session_with_meeting(uuid,uuid,uuid,text,timestamptz,integer,boolean,text),
  public.class_session_join_url(uuid) to authenticated;
commit;
