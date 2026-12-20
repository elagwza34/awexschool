begin;
set local lock_timeout='4s';
create table liveschool_internal.student_playback (
 student uuid references public.profiles(user_id),
 course uuid references public.courses(id),
 asset text not null,
 position_ms integer not null check(position_ms>=0),
 revision bigint not null default 1,
 updated_at timestamptz not null default clock_timestamp(),
 primary key(student,course,asset)
);
alter table liveschool_internal.student_playback enable row level security;
revoke all on liveschool_internal.student_playback from public,anon,authenticated;
-- A resume bookmark cannot issue a lesson completion.
create function public.lesson_bookmark(p_course uuid,p_lesson uuid,p_asset text,p_ms integer default null,p_revision bigint default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); row_data liveschool_internal.student_playback;
begin
 if not coalesce(liveschool_internal.messaging_active(actor,array['student']),false)
 or p_asset is null or right(p_asset,4)<>'.mp4'
 or (public.lesson_materials(p_course)->(p_lesson::text)->>'asset') is distinct from p_asset
 then raise insufficient_privilege;end if;
 if p_ms is not null then
   if p_revision is null or p_revision<0 or p_ms<0 then raise invalid_parameter_value;end if;
   if p_revision=0 then
     insert into liveschool_internal.student_playback(student,course,asset,position_ms)
     values(actor,p_course,p_asset,p_ms) on conflict do nothing;
   else
     update liveschool_internal.student_playback set position_ms=p_ms,revision=revision+1,updated_at=clock_timestamp()
     where student=actor and course=p_course and asset=p_asset and revision=p_revision;
   end if;
   if not found then raise exception 'stale_position';end if;
 end if;
 select * into row_data from liveschool_internal.student_playback where student=actor and course=p_course and asset=p_asset;
 return jsonb_build_object('ms',coalesce(row_data.position_ms,0),'revision',coalesce(row_data.revision,0));
end $$;
revoke all on function public.lesson_bookmark(uuid,uuid,text,integer,bigint) from public,anon;
grant execute on function public.lesson_bookmark(uuid,uuid,text,integer,bigint) to authenticated;
commit;
