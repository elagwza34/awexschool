begin;
set local lock_timeout='4s';
set local statement_timeout='20s';
lock table public.teacher_profile_changes in access exclusive mode;
do $pre$
begin
 if (select md5(jsonb_agg(to_jsonb(c) order by c.id)::text) from public.teacher_profile_changes c) is distinct from '1d106c3ad68993251cfac039e0f89e84' then raise exception 'Profile state changed'; end if;
end $pre$;
alter table public.teacher_profile_changes
 add educational_name text check(length(trim(educational_name)) between 2 and 100),
 add years smallint check(years>=0);

create function public.submit_teacher_identity(p_bio text,p_qualification text,p_phone text,p_name text,p_years integer)
returns uuid language plpgsql security definer set search_path='' as $$
declare k uuid;
begin
 k:=public.submit_teacher_profile(p_bio,p_qualification,p_phone);
 if k is null then return null; end if;
 update public.teacher_profile_changes set educational_name=nullif(trim(p_name),''), years=p_years
 where id=k and teacher_id=auth.uid();
 return k;
end $$;
revoke all on function public.submit_teacher_identity(text,text,text,text,integer) from public,anon;
grant execute on function public.submit_teacher_identity(text,text,text,text,integer) to authenticated;

create function liveschool_internal.publish_identity() returns trigger language plpgsql set search_path='' as $$
begin
 update public.teacher_profiles set full_name=coalesce(new.educational_name,full_name),
 experience_years=coalesce(new.years,experience_years) where user_id=new.teacher_id;
 return new;
end $$;
create trigger publish_identity after update of approved on public.teacher_profile_changes
 for each row when (old.reviewed_at is null and new.approved and new.reviewed_at is not null and (new.educational_name is not null or new.years is not null))
 execute function liveschool_internal.publish_identity();

-- Only a server-validated, metadata-free thumbnail is stored. Replacement invalidates the prior public URL.
create table liveschool_internal.teacher_thumbnails(
 teacher uuid primary key references public.teacher_profiles(user_id) on delete cascade,
 token uuid unique not null, image bytea not null check(octet_length(image) between 12 and 131072),
 changed_at timestamptz not null default now()
);
revoke all on liveschool_internal.teacher_thumbnails from public,anon,authenticated;
create function public.replace_teacher_thumbnail(p_actor uuid,p_image text) returns boolean
language plpgsql security definer set search_path='' as $$
declare k uuid:=gen_random_uuid();
begin
 if not coalesce(liveschool_internal.has_active_role(p_actor,array['teacher']),false) then return false; end if;
 update public.teacher_profiles set portrait_path='/teachers/u-'||k||'.webp' where user_id=p_actor;
 if not found then return false; end if;
 insert into liveschool_internal.teacher_thumbnails(teacher,token,image) values(p_actor,k,decode(p_image,'base64'))
 on conflict(teacher) do update set token=excluded.token,image=excluded.image,changed_at=now();
 return true;
end $$;
create function public.read_teacher_thumbnail(p_token uuid) returns text
language sql stable security definer set search_path='' as $$
 select encode(t.image,'base64') from liveschool_internal.teacher_thumbnails t
 join public.teacher_profiles p on p.user_id=t.teacher and p.portrait_path='/teachers/u-'||t.token||'.webp'
 where t.token=p_token and liveschool_internal.has_active_role(t.teacher,array['teacher'])
$$;
revoke all on function public.replace_teacher_thumbnail(uuid,text),public.read_teacher_thumbnail(uuid) from public,anon,authenticated;
grant execute on function public.replace_teacher_thumbnail(uuid,text),public.read_teacher_thumbnail(uuid) to service_role;
alter table liveschool_internal.teacher_thumbnails enable row level security;
revoke all on liveschool_internal.teacher_thumbnails from service_role;
revoke all on function liveschool_internal.publish_identity() from public,anon,authenticated,service_role;
revoke all on function public.submit_teacher_identity(text,text,text,text,integer) from service_role;
do $verify$
declare f regprocedure; a regprocedure:='public.submit_teacher_identity(text,text,text,text,integer)'::regprocedure;
begin
 if (select md5(jsonb_agg(to_jsonb(c)-'educational_name'-'years' order by c.id)::text) from public.teacher_profile_changes c) is distinct from '1d106c3ad68993251cfac039e0f89e84'
 or exists(select from public.teacher_profile_changes where educational_name is not null or years is not null)
 or not (select relrowsecurity from pg_class where oid='liveschool_internal.teacher_thumbnails'::regclass)
 or not exists(select from pg_trigger where tgname='publish_identity' and tgrelid='public.teacher_profile_changes'::regclass and tgenabled='O')
 then raise exception 'Profile verification failed'; end if;
 foreach f in array array[a,'public.read_teacher_thumbnail(uuid)'::regprocedure,'public.replace_teacher_thumbnail(uuid,text)'::regprocedure] loop
 if has_function_privilege('anon',f,'execute') or has_function_privilege('authenticated',f,'execute')<>(f=a) or has_function_privilege('service_role',f,'execute')<>(f<>a) then raise exception 'Identity grant mismatch';end if;
 end loop;
end $verify$;
rollback;
select to_regclass('liveschool_internal.teacher_thumbnails') is null and not exists(select from pg_attribute where attrelid='public.teacher_profile_changes'::regclass and attname='educational_name') as rolled_back;
