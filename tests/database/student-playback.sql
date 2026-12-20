begin;
-- Isolate the bookmark protocol from media publication and Storage in this fixture.
create or replace function public.lesson_materials(p_course uuid) returns jsonb language sql stable as $$
 select case when p_course=md5('c')::uuid and auth.uid()=md5('student')::uuid
 then jsonb_build_object(md5('video')::uuid,jsonb_build_object('asset','test.mp4')) else '{}'::jsonb end
$$;
do $$ declare c uuid:=md5('c')::uuid; l uuid:=md5('video')::uuid;
begin
 perform set_config('request.jwt.claim.sub',md5('student')::uuid::text,true);
 assert lesson_bookmark(c,l,'test.mp4',32000,0)->>'revision'='1';
 assert lesson_bookmark(c,l,'test.mp4')->>'ms'='32000';
 assert lesson_bookmark(c,l,'test.mp4',45000,1)->>'revision'='2';
 begin perform lesson_bookmark(c,l,'test.mp4',0,1);assert false;exception when raise_exception then assert sqlerrm='stale_position';end;
 begin perform lesson_bookmark(c,l,'other.mp4');assert false;exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',md5('other')::uuid::text,true);
 begin perform lesson_bookmark(c,l,'test.mp4');assert false;exception when insufficient_privilege then null;end;
 assert not has_table_privilege('authenticated','liveschool_internal.student_playback','select');
end $$;
rollback;
select 'PASS scoped playback resume, stale write and isolation';
