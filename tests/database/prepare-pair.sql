do $$ declare t uuid:=md5('teacher')::uuid; a uuid:=md5('admin')::uuid; u uuid:=md5('student')::uuid;
 c uuid:=md5('class')::uuid; b uuid; f uuid; v record; k uuid; marker timestamptz;
begin
 insert into public.remedial_permissions values(a,'edit') on conflict do nothing;
 if current_database()<>'qa85_connected' then
   insert into public.remedial_memberships(class_id,student_id) values(c,u);
 end if;
 perform set_config('request.jwt.claim.sub',t::text,true);
 select id into strict b from exam_bank('Pair','[{"kind":"single","prompt":"Choose","options":["A","B"],"answer_key":[1],"points":2},{"kind":"essay","prompt":"Explain","points":2}]') where title='Pair';
 assert not has_function_privilege('authenticated','public.prepare_remedial_pair(uuid,uuid,int,numeric,timestamptz)','execute');
 assert not prepare_remedial_pair(c,b,b,'Same competency and difficulty',20,60,clock_timestamp()+interval '8 seconds',clock_timestamp()+interval '4 seconds');
 select id into strict f from exam_bank('Final','[{"kind":"single","prompt":"Which is correct","options":["C","D"],"answer_key":[1],"points":2},{"kind":"essay","prompt":"Justify","points":2}]') where title='Final';
 if current_database()='qa85_connected' then
 assert prepare_mapped_pair(c,b,f,'Same competency and difficulty',20,60,clock_timestamp()+interval '8 seconds',clock_timestamp()+interval '4 seconds',array['Choice','Reasoning']);
 else
 assert prepare_remedial_pair(c,b,f,'Same competency and difficulty',20,60,clock_timestamp()+interval '8 seconds',clock_timestamp()+interval '4 seconds');
 end if;
 assert not prepare_remedial_pair(c,b,f,'Same competency and difficulty',20,60,clock_timestamp()+interval '8 seconds',clock_timestamp()+interval '4 seconds');
 assert remedial_evaluations('teacher')->0->>'difference' is null;
 perform set_config('request.jwt.claim.sub',md5('other')::uuid::text,true);
 assert remedial_evaluations('family',u)='[]';
 perform set_config('request.jwt.claim.sub',a::text,true);
 for v in select w.id from academic.exams x join academic.versions w on w.exam=x.id where x.remedial=c loop
 perform exam_transition(v.id,'published');
 end loop;
 if current_database()='qa85_connected' then perform remedial_transition(c,'active'); end if;
end $$;
