begin;
create table public.teacher_profile_changes(
 id uuid primary key default gen_random_uuid(),
 teacher_id uuid not null references public.teacher_profiles(user_id),
 bio text not null check(length(trim(bio)) between 20 and 1500),
 qualification text not null check(length(trim(qualification)) between 2 and 160),
 phone text not null check(phone ~ '^[+]?[0-9]{8,15}$'),
 created_at timestamptz not null default now(),
 reviewed_at timestamptz,
 reviewed_by uuid references public.profiles(user_id),
 approved boolean,
 reason text check(length(reason)<=500),
 check(reviewed_by is distinct from teacher_id)
);
create unique index teacher_one_profile_review on public.teacher_profile_changes(teacher_id) where reviewed_at is null;
alter table public.teacher_profile_changes enable row level security;
revoke all on public.teacher_profile_changes from public,anon,authenticated;
grant select on public.teacher_profile_changes to authenticated;
create function liveschool_internal.can_read_profile_change(p_teacher uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select liveschool_internal.has_active_role(auth.uid(),array['admin'])
   or (p_teacher=auth.uid() and liveschool_internal.has_active_role(auth.uid(),array['teacher']));
$$;
revoke all on function liveschool_internal.can_read_profile_change(uuid) from public,anon;
grant execute on function liveschool_internal.can_read_profile_change(uuid) to authenticated;
create policy teacher_profile_review_read on public.teacher_profile_changes for select to authenticated
 using (liveschool_internal.can_read_profile_change(teacher_id));
create function public.submit_teacher_profile(p_bio text,p_qualification text,p_phone text)
returns uuid language plpgsql security definer set search_path='' as $$
declare change uuid;
begin
 if not coalesce(liveschool_internal.has_active_role(auth.uid(),array['teacher']),false) then return null; end if;
 insert into public.teacher_profile_changes(teacher_id,bio,qualification,phone)
 values(auth.uid(),trim(p_bio),trim(p_qualification),trim(p_phone)) returning id into change;
 return change;
end $$;
create function public.review_teacher_profile(p_id uuid,p_approve boolean,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare item public.teacher_profile_changes%rowtype;
begin
 if not coalesce(liveschool_internal.has_active_role(auth.uid(),array['admin']),false)
   or p_approve is null or (not p_approve and nullif(trim(p_reason),'') is null) then return false; end if;
 select * into item from public.teacher_profile_changes
 where id=p_id and reviewed_at is null and teacher_id<>auth.uid() for update;
 if not found then return false; end if;
 if p_approve then
   if not coalesce(liveschool_internal.has_active_role(item.teacher_id,array['teacher']),false) then return false; end if;
   update public.teacher_profiles set bio=item.bio,qualification=item.qualification,
     onboarding_details=jsonb_set(onboarding_details,'{phone}',to_jsonb(item.phone))
     where user_id=item.teacher_id;
   if not found then return false; end if;
 end if;
 update public.teacher_profile_changes set reviewed_at=now(),reviewed_by=auth.uid(),
   approved=p_approve,reason=nullif(trim(p_reason),'') where id=item.id;
 return true;
end $$;
revoke all on function public.submit_teacher_profile(text,text,text), public.review_teacher_profile(uuid,boolean,text) from public,anon;
grant execute on function public.submit_teacher_profile(text,text,text), public.review_teacher_profile(uuid,boolean,text) to authenticated;
commit;
