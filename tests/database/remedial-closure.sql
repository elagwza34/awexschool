begin;
\ir auto-group-setup.sql
do $$ declare a uuid:=md5('admin')::uuid; t uuid:=md5('teacher')::uuid; c uuid:=md5('class')::uuid; s uuid:=gen_random_uuid();
begin
 insert into public.remedial_permissions values(a,'edit');
 insert into public.class_sessions(id,teacher_id,title,starts_at,ends_at,status,remedial_class_id)
 values(s,t,'Delivered',now()-interval '2 hours',now()-interval '1 hour','completed',c);
 perform set_config('request.jwt.claim.sub',t::text,true);
 begin perform close_remedial_operations(c,'self');assert false;exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert close_remedial_operations(c,'Delivery reviewed');
 assert not close_remedial_operations(c,'Retry');
 assert (remedial_evaluations('admin')->0->>'operational_end') is not null;
 assert (select status='active' from public.remedial_classes where id=c);
 begin
  insert into public.class_sessions(id,teacher_id,title,starts_at,ends_at,status,remedial_class_id)
  values(gen_random_uuid(),t,'Extra',now()+interval '1 day',now()+interval '25 hours','scheduled',c);
  assert false;
 exception when raise_exception then assert sqlerrm='remedial_operations_closed';end;
 assert not exists(select from academic.exams where remedial=c);
end $$;
rollback;
select 'PASS operational closure without fabricated grades';
