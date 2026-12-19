begin read only;
do $$
declare f regprocedure:='public.remedial_save(uuid,text,text,text,text,text,date,date,integer,uuid)'::regprocedure;
begin
  assert (select proargnames[10]='p_teacher' and prorettype='uuid'::regtype from pg_proc where oid=f);
  assert has_function_privilege('authenticated',f,'execute');
  assert not has_function_privilege('anon',f,'execute');
  assert not has_function_privilege('service_role',f,'execute');
  assert has_function_privilege('authenticated','public.remedial_delete(uuid)','execute');
  assert not has_function_privilege('anon','public.remedial_delete(uuid)','execute');
end $$;
rollback;
\echo PASS remedial save teacher overload and role grants
