begin;
set local lock_timeout='3s';
-- Intake details extend the existing family request. Never search Auth on behalf of a parent.
create table liveschool_internal.family_intake (
  request uuid primary key references liveschool_internal.family_requests(id),
  contact text not null,
  relation text not null,
  new_student boolean not null
);
alter table liveschool_internal.family_intake enable row level security;
revoke all on liveschool_internal.family_intake from public,anon,authenticated,service_role;

create function public.submit_family_intake(p_email text,p_relation text,p_new boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); k uuid; address text:=lower(btrim(p_email));
begin
  if liveschool_internal.messaging_active(actor,array['parent']) is not true
    or p_new is null or coalesce(length(address),0) not between 5 and 254
    or address !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'
    or coalesce(length(btrim(p_relation)),0) not between 2 and 60 then return null; end if;
  perform 1 from public.profiles where user_id=actor for update;
  select r.id into k from liveschool_internal.family_requests r
    join liveschool_internal.family_intake i on i.request=r.id
    where r.guardian=actor and r.closed is null and i.contact=address;
  if found then return k; end if;
  insert into liveschool_internal.family_requests(creator,guardian,paired)
    values(actor,actor,clock_timestamp()) returning id into k;
  insert into liveschool_internal.family_intake values(k,address,btrim(p_relation),p_new);
  return k;
end $$;

create function public.family_intake_details()
returns table(request uuid,contact text,relation text,new_student boolean)
language sql stable security definer set search_path='' as $$
  select i.request,i.contact,i.relation,i.new_student from liveschool_internal.family_intake i
    join liveschool_internal.family_requests r on r.id=i.request
    where (r.guardian=auth.uid() and liveschool_internal.messaging_active(auth.uid(),array['parent']))
       or (r.closed is null and liveschool_internal.messaging_active(auth.uid(),array['admin']))
$$;

-- Require an independent active student matching both the reviewed identifier and the intake.
create function public.approve_family_intake(p_request uuid,p_student uuid,p_evidence text,p_verified boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare address text;
begin
  if liveschool_internal.messaging_active(auth.uid(),array['admin']) is not true
     or p_verified is not true or p_student is null or p_student=auth.uid()
     or coalesce(length(btrim(p_evidence)),0) not between 3 and 500 then return false; end if;
  select i.contact into address from liveschool_internal.family_requests r
    join liveschool_internal.family_intake i on i.request=r.id
    where r.id=p_request and r.student is null and r.closed is null
      and r.guardian not in (auth.uid(),p_student) for update of r;
  if not found then return false; end if;
  perform 1 from auth.users where id=p_student and lower(email)=address and email_confirmed_at is not null
    and deleted_at is null and (banned_until is null or banned_until<=now()) for share;
  if not found then return false; end if;
  update liveschool_internal.family_requests set student=p_student where id=p_request;
  if public.review_family_link(p_request,true,p_evidence,true) is not true then
    raise exception 'family review not accepted';
  end if;
  return true;
exception when unique_violation or raise_exception then return false;
end $$;

create function public.reject_family_intake(p_request uuid,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if liveschool_internal.messaging_active(auth.uid(),array['admin']) is not true
    or coalesce(length(btrim(p_reason)),0) not between 3 and 500 then return false; end if;
  update liveschool_internal.family_requests r set closed=clock_timestamp(),decision=false,
    reviewer=auth.uid(),evidence=btrim(p_reason)
    where r.id=p_request and r.student is null and r.guardian<>auth.uid() and r.closed is null
      and exists(select from liveschool_internal.family_intake i where i.request=r.id);
  return found;
end $$;

create function public.pending_family_intakes()
returns table(id uuid,guardian uuid,guardian_name text,opened timestamptz,paired timestamptz)
language sql stable security definer set search_path='' as $$
  select r.id,r.guardian,p.display_name::text,r.opened,r.paired
  from liveschool_internal.family_requests r join liveschool_internal.family_intake i on i.request=r.id
  join public.profiles p on p.user_id=r.guardian
  where r.closed is null and r.student is null and r.guardian<>auth.uid()
    and liveschool_internal.messaging_active(auth.uid(),array['admin'])
  order by r.opened
$$;
revoke all on function public.submit_family_intake(text,text,boolean),public.family_intake_details(),
  public.approve_family_intake(uuid,uuid,text,boolean),public.reject_family_intake(uuid,text),
  public.pending_family_intakes() from public,anon,authenticated,service_role;
grant execute on function public.submit_family_intake(text,text,boolean),public.family_intake_details(),
  public.approve_family_intake(uuid,uuid,text,boolean),public.reject_family_intake(uuid,text),
  public.pending_family_intakes() to authenticated;
notify pgrst,'reload schema';
commit;
