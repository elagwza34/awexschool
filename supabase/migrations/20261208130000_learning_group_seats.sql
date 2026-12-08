create function liveschool_internal.learning_group_seats_used(p_group uuid)
returns bigint
language sql stable
set search_path = ''
as $$
  select count(*) from (
    select student_id from public.group_members where group_id = p_group
    union
    select student_id from public.group_join_requests
    where group_id = p_group
      and (status = 'paid' or (status = 'reserved' and expires_at > statement_timestamp()))
  ) as occupants;
$$;

create function liveschool_internal.guard_learning_group_capacity()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  group_capacity integer;
begin
  if tg_table_name = 'learning_groups' then
    if new.capacity < old.capacity
       and new.capacity < liveschool_internal.learning_group_seats_used(old.id) then
      raise exception 'group_capacity' using errcode = '23514';
    end if;
  else
    select capacity into group_capacity from public.learning_groups where id = new.group_id for update;
    if liveschool_internal.learning_group_seats_used(new.group_id) >= group_capacity
       and not exists (select 1 from public.group_members where group_id = new.group_id and student_id = new.student_id)
       and not exists (
         select 1 from public.group_join_requests where group_id = new.group_id and student_id = new.student_id
           and (status = 'paid' or (status = 'reserved' and expires_at > statement_timestamp()))
       ) then
      raise exception 'group_capacity' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

create trigger guard_learning_group_capacity
  before update of capacity on public.learning_groups
  for each row execute function liveschool_internal.guard_learning_group_capacity();
create trigger guard_learning_group_member_capacity
  before insert or update of group_id, student_id on public.group_members
  for each row execute function liveschool_internal.guard_learning_group_capacity();

create function public.request_learning_group_seat(p_group uuid)
returns text
language plpgsql security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  target public.learning_groups%rowtype;
begin
  if not exists (
    select 1 from public.profiles p join public.account_roles r on r.user_id = p.user_id
    where p.user_id = actor and p.status = 'active' and r.role_code = 'student'
  ) then raise exception 'group_forbidden' using errcode = '42501'; end if;

  select * into target from public.learning_groups where id = p_group for update;
  if not found or not target.active or not exists (
    select 1 from public.courses where id = target.course_id and status = 'published'
  ) then raise exception 'group_unavailable' using errcode = '23514'; end if;

  if exists (select 1 from public.group_members where group_id = p_group and student_id = actor) then
    return 'member';
  end if;

  update public.group_join_requests set status = 'expired'
  where group_id = p_group and student_id = actor and status = 'reserved' and expires_at <= statement_timestamp();
  if exists (select 1 from public.group_join_requests where group_id = p_group and student_id = actor and status in ('reserved', 'paid')) then
    return 'reserved';
  end if;
  if liveschool_internal.learning_group_seats_used(p_group) >= target.capacity then
    raise exception 'group_capacity' using errcode = '23514';
  end if;

  insert into public.group_join_requests(group_id, student_id, fee_minor, expires_at)
  values (p_group, actor, target.fee_minor, 'infinity'::timestamptz);
  return 'reserved';
end;
$$;

create function public.review_learning_group_request(p_request uuid, p_approve boolean)
returns boolean
language plpgsql security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  request public.group_join_requests%rowtype;
  target public.learning_groups%rowtype;
begin
  if not exists (
    select 1 from public.profiles p join public.account_roles r on r.user_id = p.user_id
    where p.user_id = actor and p.status = 'active' and r.role_code in ('owner', 'admin')
  ) then raise exception 'group_forbidden' using errcode = '42501'; end if;
  if p_approve is null then return false; end if;

  select g.* into target from public.learning_groups g
  join public.group_join_requests r on r.group_id = g.id where r.id = p_request for update of g;
  if not found then return false; end if;
  select * into request from public.group_join_requests where id = p_request for update;
  if not found or request.status not in ('reserved', 'paid')
    or (request.status = 'reserved' and request.expires_at <= statement_timestamp()) then
    return false;
  end if;

  if p_approve then
    if not target.active or not exists (
      select 1 from public.courses where id = target.course_id and status = 'published'
    ) or not exists (
      select 1 from public.profiles p join public.account_roles r on r.user_id = p.user_id
      where p.user_id = request.student_id and p.status = 'active' and r.role_code = 'student'
    ) then raise exception 'group_unavailable' using errcode = '23514'; end if;

    insert into public.group_members(group_id, student_id) values (request.group_id, request.student_id)
    on conflict (group_id, student_id) do nothing;
  end if;

  update public.group_join_requests
  set status = case when p_approve then 'approved' else 'rejected' end,
      reviewed_by = actor, reviewed_at = statement_timestamp()
  where id = p_request;
  return true;
end;
$$;

create function public.learning_group_seat_status(p_groups uuid[])
returns table (group_id uuid, seats_left integer, fee_minor bigint, viewer_status text)
language sql stable security definer
set search_path = ''
as $$
  select g.id, greatest(0, g.capacity - liveschool_internal.learning_group_seats_used(g.id))::integer,
    g.fee_minor,
    case
      when exists (select 1 from public.group_members m where m.group_id = g.id and m.student_id = auth.uid()) then 'member'
      when exists (
        select 1 from public.group_join_requests r where r.group_id = g.id and r.student_id = auth.uid()
          and (r.status = 'paid' or (r.status = 'reserved' and r.expires_at > statement_timestamp()))
      ) then 'reserved'
    end
  from public.learning_groups g join public.courses c on c.id = g.course_id
  where g.id = any(p_groups) and g.active and c.status = 'published';
$$;

revoke all on function liveschool_internal.learning_group_seats_used(uuid),
  liveschool_internal.guard_learning_group_capacity() from public, anon, authenticated;
revoke all on function public.request_learning_group_seat(uuid),
  public.review_learning_group_request(uuid, boolean),
  public.learning_group_seat_status(uuid[]) from public, anon, authenticated;
grant execute on function public.request_learning_group_seat(uuid),
  public.review_learning_group_request(uuid, boolean) to authenticated;
grant execute on function public.learning_group_seat_status(uuid[]) to anon, authenticated;
notify pgrst, 'reload schema';
