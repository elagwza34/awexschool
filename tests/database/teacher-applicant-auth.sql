begin;

create trigger applicant_fixture_profile after insert on auth.users
  for each row execute function liveschool_internal.create_account_profile();
create function pg_temp.assert_applicant(ok boolean, label text) returns void language plpgsql as $$
begin
  if ok is distinct from true then raise exception 'Applicant contract failed: %', label; end if;
end;
$$;

select pg_temp.assert_applicant(
  not has_function_privilege('anon', 'public.reserve_teacher_applicant_signup(text,text)', 'execute')
  and not has_function_privilege('authenticated', 'public.submit_verified_teacher_application(uuid,text,jsonb)', 'execute')
  and not has_table_privilege('anon', 'liveschool_internal.teacher_applicant_signups', 'insert'),
  'browser cannot mint admissions, submit directly, or write private tables'
);

do $$
declare
  workflow boolean := to_regprocedure('public.review_teacher_file(uuid,text,bigint,text,text)') is not null;
  staged boolean:=to_regprocedure('public.teacher_stage_state(uuid)') is not null;
  token_before text;
  decision_id bigint;
  atomic_activation boolean := to_regprocedure('public.approve_teacher_documents(uuid,date,text[])') is not null;
  applicant_id uuid := gen_random_uuid();
  admin_id uuid := gen_random_uuid();
  student_id uuid := gen_random_uuid();
  parent_id uuid := gen_random_uuid();
  token text := gen_random_uuid()::text;
  digest text := encode(sha256(convert_to(token, 'UTF8')), 'hex');
  application_id uuid;
  student_application uuid;
  parent_application uuid;
  metadata jsonb := jsonb_build_object('account_kind','teacher_applicant','teacher_applicant_admission',token);
  details jsonb := '{"fullName":"Fixture Applicant","displayName":"Fixture Teacher","subject":"math","phone":"01000000000","qualification":"Education Degree","governorate":"Cairo","experience":5,"bio":"Classroom experience in multiple schools.","approach":"Guided practice with feedback.","grades":["primary-1"],"video":""}';
begin
  insert into auth.users (id,email,email_confirmed_at,raw_app_meta_data)
    values (admin_id,'admin@example.test',now(),'{"liveschool_role":"admin"}');
  insert into auth.users (id,email,raw_user_meta_data) values
    (student_id,'student@example.test','{"account_kind":"student"}'),
    (parent_id,'parent@example.test','{"account_kind":"parent"}');
  perform pg_temp.assert_applicant((select role_code = 'student' from public.account_roles where user_id = student_id), 'student default preserved');
  perform pg_temp.assert_applicant((select role_code = 'parent' from public.account_roles where user_id = parent_id), 'parent role preserved');

  set local role service_role;
  perform pg_temp.assert_applicant(public.reserve_teacher_applicant_signup('candidate@example.test', digest), 'server reserves signup');
  perform pg_temp.assert_applicant(not public.reserve_teacher_applicant_signup(' CANDIDATE@example.test ', repeat('a',64)), 'normalized email cooldown');
  reset role;
  begin
    insert into auth.users (id,email,raw_user_meta_data) values (gen_random_uuid(),'other@example.test',metadata);
    raise exception 'Admission reused for different email';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into auth.users (id,email,email_confirmed_at,raw_user_meta_data)
      values (gen_random_uuid(),'candidate@example.test',now(),metadata);
    raise exception 'Applicant auto-confirmation was accepted';
  exception when insufficient_privilege then null;
  end;
  insert into auth.users (id,email,raw_user_meta_data) values (applicant_id,'candidate@example.test',metadata);
  perform pg_temp.assert_applicant(not exists (select 1 from public.account_roles where user_id = applicant_id), 'unconfirmed applicant has no role');
  perform pg_temp.assert_applicant(not exists (select 1 from liveschool_internal.teacher_applicant_signups where teacher_applicant_signups.digest = encode(sha256(convert_to(token,'UTF8')),'hex')), 'admission consumed');
  set local role service_role;
  perform pg_temp.assert_applicant(public.submit_verified_teacher_application(applicant_id,'math',details) is null, 'unconfirmed applicant cannot submit');
  perform pg_temp.assert_applicant(public.submit_verified_teacher_application(student_id,'math',details) is null, 'unconfirmed student cannot submit');
  perform pg_temp.assert_applicant(public.submit_verified_teacher_application(parent_id,'math',details) is null, 'unconfirmed parent cannot submit');
  perform pg_temp.assert_applicant(public.submit_verified_teacher_application(admin_id,'math',details) is null, 'unrelated roles cannot submit');
  reset role;
  update auth.users set email_confirmed_at = now() where id = applicant_id;
  perform set_config('request.jwt.claim.sub', applicant_id::text, true);
  set local role authenticated;
  perform pg_temp.assert_applicant(public.is_current_teacher_applicant(), 'confirmed applicant recognized by session identity');
  reset role;
  set local role service_role;
  if to_regclass('public.teacher_intake_records') is not null then
    perform pg_temp.assert_applicant(not has_table_privilege('authenticated','public.teacher_intake_records','select')
      and not has_function_privilege('anon','public.submit_extended_teacher_application(uuid,text,jsonb,jsonb,jsonb)','execute'),
      'intake records are server only');
    insert into public.teacher_intake_records(kind,reference,actor,details) values('draft',applicant_id,applicant_id,'{}');
    application_id := public.submit_extended_teacher_application(applicant_id,'math',details,'{"birth":"1995-01-01","country":"Egypt","city":"Cairo","additional":[{"subject":"science","grades":["primary-1"]}]}','{}');
    perform pg_temp.assert_applicant(exists(select from public.teacher_intake_records where kind='application' and reference=application_id and actor=applicant_id)
      and not exists(select from public.teacher_intake_records where kind='draft' and actor=applicant_id),'draft converted atomically');
    begin
      update public.teacher_applications set teacher_user_id=applicant_id where id=application_id;
      raise exception 'Activation should be blocked';
    exception when insufficient_privilege then null;
    end;
    if not atomic_activation then
      insert into public.teacher_intake_records(kind,reference,actor,details) values('verified',application_id,admin_id,'{}');
    end if;
  else
    application_id := public.submit_verified_teacher_application(applicant_id,'math',details);
  end if;
  perform pg_temp.assert_applicant(application_id is not null, 'application can now submit');
  perform pg_temp.assert_applicant(public.submit_verified_teacher_application(applicant_id,'math',details) is null, 'duplicate pending blocked');
  reset role;
  perform pg_temp.assert_applicant((select status = 'pending' and teacher_user_id is null and email_verified_at is not null
    and requester_id is null and email = 'candidate@example.test' from public.teacher_applications where id = application_id), 'verified pending application and legacy tracking');
  perform pg_temp.assert_applicant(not exists (select 1 from public.account_roles where user_id = applicant_id), 'submission grants no role');

  update auth.users set email_confirmed_at = now() where id in (student_id, parent_id);
  set local role service_role;
  student_application := public.submit_verified_teacher_application(student_id,'math',details);
  parent_application := public.submit_verified_teacher_application(parent_id,'math',details);
  perform pg_temp.assert_applicant(public.submit_verified_teacher_application(student_id,'math',details) is null, 'linked duplicate pending blocked');
  reset role;
  perform pg_temp.assert_applicant((select requester_id = student_id and status = 'pending' and teacher_user_id is null
    from public.teacher_applications where id = student_application), 'student requester linkage preserved');
  perform pg_temp.assert_applicant((select requester_id = parent_id and status = 'pending' and teacher_user_id is null
    from public.teacher_applications where id = parent_application), 'parent requester linkage preserved');
  update public.teacher_intake_rate_limits set attempt_count = 5 where scope = 'submit' and subject_key = 'user:' || student_id;
  set local role service_role;
  perform pg_temp.assert_applicant(public.submit_verified_teacher_application(student_id,'science',details) is null, 'per-account limit applies across subjects');
  reset role;
  update public.teacher_intake_rate_limits set attempt_count = 20 where scope = 'submit'
    and subject_key = 'ip:' || encode(sha256(convert_to('verified linked teacher applications', 'UTF8')), 'hex');
  set local role service_role;
  perform pg_temp.assert_applicant(public.submit_verified_teacher_application(parent_id,'science',details) is null, 'linked cohort cap applies across accounts');
  reset role;
  update public.teacher_intake_rate_limits set attempt_count = 20 where scope = 'submit' and subject_key = 'ip:teacher-applicant-signup-global-hour';
  set local role service_role;
  perform pg_temp.assert_applicant(not public.reserve_teacher_applicant_signup('fresh@example.test', repeat('b',64)), 'signup cap applies across emails');
  reset role;
  perform pg_temp.assert_applicant(not exists (select 1 from liveschool_internal.teacher_applicant_signups where teacher_applicant_signups.digest = repeat('b',64)), 'global denial does not mint an admission');

  set local role authenticated;
  begin
    perform public.complete_verified_teacher_applicant(application_id,'candidate@example.test',details);
    raise exception 'Applicant completed own onboarding';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claim.sub', admin_id::text, true);
  perform pg_temp.assert_applicant(public.complete_verified_teacher_applicant(application_id,'candidate@example.test',details) is null, 'administrator cannot onboard pending applicant');
  reset role;
  if workflow then
    perform public.save_teacher_review(application_id,0,'accepted','',0);
    assert exists(select from public.in_app_notifications where recipient_id=applicant_id and source_id=application_id);
    assert not exists(select from public.account_roles where user_id=applicant_id);
  else
    update public.teacher_applications set status = 'accepted' where id = application_id;
  end if;
  set local role authenticated;
  perform pg_temp.assert_applicant(public.complete_verified_teacher_applicant(application_id,null,details) is null, 'activation requires the verified email');
  if atomic_activation then
    perform set_config('request.jwt.claim.sub', applicant_id::text, true);
    begin
      perform public.approve_teacher_documents(application_id,current_date,array['primary-1']);
      raise exception 'self approval allowed';
    exception when insufficient_privilege then null;
    end;
    perform set_config('request.jwt.claim.sub', admin_id::text, true);
    begin
      perform public.approve_teacher_documents(application_id,current_date,array['primary-1']);
      raise exception 'missing proof allowed';
    exception when raise_exception then if sqlerrm <> 'missing_evidence' then raise; end if;
    end;
    reset role;
    insert into public.teacher_intake_records(kind,reference,actor,details,files) values
      ('review',application_id,admin_id,'{"agreement":"fixture"}','{}'),
      ('identity',application_id,applicant_id,jsonb_build_object('name','QA Example Test Teacher','acceptedVersion',now()),'{"card":{"body":"fixture"},"degree":{"body":"fixture"}}');
    if staged then
      assert not has_function_privilege('authenticated','public.resubmit_teacher_changes(uuid,boolean,jsonb,uuid)','execute');
      assert not has_function_privilege('anon','public.teacher_stage_state(uuid)','execute');
      assert not has_function_privilege('authenticated','liveschool_internal.stage_revision(uuid)','execute');
      begin
        update public.teacher_intake_records set files=files-'degree' where reference=application_id and kind='identity';
        perform public.approve_teacher_stage(application_id,2,public.teacher_stage_state(application_id)->>'revision','');
        raise exception 'missing degree'; exception when raise_exception then assert sqlerrm='missing_evidence';
      end;
      begin
        update public.teacher_intake_records set details=teacher_intake_records.details-'name' where reference=application_id and kind='identity';
        perform public.approve_teacher_stage(application_id,1,public.teacher_stage_state(application_id)->>'revision','');
        raise exception 'missing name'; exception when raise_exception then assert sqlerrm='missing_personal';
      end;
      begin
        update public.teacher_intake_records set details=teacher_intake_records.details-'acceptedVersion' where reference=application_id and kind='identity';
        perform public.approve_teacher_stage(application_id,4,public.teacher_stage_state(application_id)->>'revision','');
        raise exception 'missing agreement'; exception when raise_exception then assert sqlerrm='agreement_pending';
      end;
      begin
        perform public.save_teacher_review(application_id,1,'approved','',0);
        raise exception 'bypass'; exception when raise_exception then assert sqlerrm='versioned_stage_required';
      end;
    end if;
    update auth.users set email_confirmed_at=null where id=applicant_id;
    set local role authenticated;
    begin
      perform public.approve_teacher_documents(application_id,current_date,array['primary-1']);
      raise exception 'invalid account activated';
    exception when raise_exception then if sqlerrm <> 'activation_failed' then raise; end if;
    end;
    reset role;
    perform pg_temp.assert_applicant(not exists(select from public.teacher_intake_records where reference=application_id and kind='verified'),'failed activation rolls verification back');
    update auth.users set email_confirmed_at=now() where id=applicant_id;
    update public.teacher_applications set details=jsonb_set(teacher_applications.details,'{grades}','["primary-1","secondary-2"]') where id=application_id;
    set local role authenticated;
    begin
      perform public.approve_teacher_documents(application_id,current_date,array['primary-1','secondary-2']);
      raise exception 'review grade allowed';
    exception when raise_exception then if sqlerrm <> 'grade_scope_changed' then raise; end if;
    end;
    if staged then
      begin perform public.approve_teacher_documents(application_id,current_date,array['primary-1']);
        raise exception 'early activation'; exception when raise_exception then assert sqlerrm='stages_required'; end;
      token_before:=public.teacher_stage_state(application_id)->>'revision';
      perform public.approve_teacher_stage(application_id,1,token_before,'verified');
      begin perform public.approve_teacher_stage(application_id,1,token_before,'duplicate');
       raise exception 'duplicate'; exception when raise_exception then assert sqlerrm='stale_review'; end;
      begin perform public.approve_teacher_stage(application_id,1,public.teacher_stage_state(application_id)->>'revision','duplicate');
       raise exception 'duplicate'; exception when raise_exception then assert sqlerrm='duplicate_approval'; end;
      perform public.request_teacher_changes(application_id,2,public.teacher_stage_state(application_id)->>'revision',array['experience','qualification','degree'],'Please correct');
      begin perform public.approve_teacher_stage(application_id,2,public.teacher_stage_state(application_id)->>'revision','');
       raise exception 'open'; exception when raise_exception then assert sqlerrm='unresolved_teacher_correction'; end;
      reset role;
      perform set_config('request.jwt.claim.sub',applicant_id::text,true);
      begin perform public.approve_teacher_stage(application_id,2,token_before,'');
       raise exception 'self'; exception when insufficient_privilege then null; end;
      assert public.teacher_stage_state(application_id)->>'revision' is null;
      perform public.resubmit_teacher_changes(application_id,false,(select jsonb_agg(jsonb_build_object('v',id,'k',target,'proposal',
       case when target='experience' then '{"experience":6}'::jsonb else '{"qualification":"Math degree"}'::jsonb end))
       from liveschool_internal.open_corrections(application_id,false)),applicant_id);
      select max(id) into decision_id from liveschool_internal.evidence_events where application=application_id and item='degree';
      decision_id:=public.replace_teacher_file(application_id,'degree',decision_id,applicant_id,'{"ext":"pdf","body":"updated"}');
      assert public.open_teacher_file(application_id,'degree',0)->>'body'='fixture';
      assert public.open_teacher_file(application_id,'degree',decision_id)->>'body'='updated';
      assert liveschool_internal.correction_source(application_id,false)#>>'{values,experience}'='5';
      perform set_config('request.jwt.claim.sub',admin_id::text,true);
      set local role authenticated;
      for i in 2..5 loop
        perform public.approve_teacher_stage(application_id,i,public.teacher_stage_state(application_id)->>'revision','');
      end loop;
      assert public.teacher_stage_state(application_id)#>>'{scope,values,experience}'='6';
      assert public.teacher_stage_state(application_id)->'approved'='[1,2,3,4,5]'::jsonb;
      assert public.teacher_stage_state(application_id)->>'activated'='false';
      reset role;
      assert (select count(*)=5 from public.in_app_notifications where source_id=application_id and event_key like '%:section:%');
      assert (select count(*)=1 from public.in_app_notifications where source_id=application_id and event_key like '%:file:%');
      assert (select count(*)=2 from public.in_app_notifications where source_id=application_id and event_key like '%:target:%');
      set local role authenticated;
      perform public.request_teacher_changes(application_id,2,public.teacher_stage_state(application_id)->>'revision',array['degree'],'Second scan');
      assert public.teacher_stage_state(application_id)->'approved'='[1,3,4]'::jsonb;
      reset role;
      select max(id) into decision_id from liveschool_internal.evidence_events where application=application_id and item='degree';
      perform public.replace_teacher_file(application_id,'degree',decision_id,applicant_id,'{"ext":"pdf","body":"second"}');
      set local role authenticated;
      perform public.approve_teacher_stage(application_id,2,public.teacher_stage_state(application_id)->>'revision','');
      perform public.approve_teacher_stage(application_id,5,public.teacher_stage_state(application_id)->>'revision','');
    elsif workflow then
      decision_id:=public.review_teacher_file(application_id,'degree',0,'replace','New scan');
      begin
        perform public.approve_teacher_documents(application_id,current_date,array['primary-1']);
        raise exception 'unreviewed replacement';
      exception when raise_exception then if sqlerrm<>'unresolved_document_review' then raise; end if;
      end;
      reset role;
      perform set_config('request.jwt.claim.sub',applicant_id::text,true);
      assert public.open_teacher_file(application_id,'degree',0)->>'body'='fixture';
      decision_id:=public.replace_teacher_file(application_id,'degree',decision_id,applicant_id,'{"ext":"pdf","body":"new scan"}');
      perform set_config('request.jwt.claim.sub',admin_id::text,true);
      set local role authenticated;
      perform public.review_teacher_file(application_id,'degree',decision_id,'approved','');
    end if;
    -- Rehearse recovery of an earlier approval, then undo just this branch.
    begin
      reset role;
      insert into public.teacher_intake_records(kind,reference,actor,details)
        values('verified',application_id,admin_id,jsonb_build_object('start',current_date-1));
      set local role authenticated;
      begin
        perform public.approve_teacher_documents(application_id,current_date,array['primary-1']);
        raise exception 'previous approval date changed';
      exception when raise_exception then if sqlerrm <> 'verification_date_changed' then raise; end if;
      end;
      perform pg_temp.assert_applicant(public.approve_teacher_documents(application_id,current_date-1,array['primary-1'])=applicant_id,'reuse prior verification');
      raise exception 'revert branch' using errcode='P9998';
    exception when sqlstate 'P9998' then null;
    end;
    perform pg_temp.assert_applicant(public.approve_teacher_documents(application_id,current_date,array['primary-1'])=applicant_id,'activate existing account');
    reset role;
    if staged then
      assert public.teacher_stage_counts(array[application_id])->>application_id::text='5';
      assert public.teacher_stage_state(application_id)->>'activated'='true';
    end if;
    perform pg_temp.assert_applicant(exists(select from public.teacher_profiles where user_id=applicant_id and onboarding_details->'grades'='["primary-1"]'::jsonb),'only eligible grades activated');
    perform pg_temp.assert_applicant(exists(select from public.teacher_intake_records where kind='verified' and reference=application_id and actor=admin_id),'verification recorded');
    set local role authenticated;
    begin
      perform public.approve_teacher_documents(application_id,current_date,array['primary-1']);
      raise exception 'duplicate activation';
    exception when raise_exception then if sqlerrm <> 'invalid_applicant' then raise; end if;
    end;
  else
    perform pg_temp.assert_applicant(public.complete_verified_teacher_applicant(application_id,'candidate@example.test',details) = applicant_id, 'administrator onboards accepted applicant');
  end if;
  perform pg_temp.assert_applicant(public.complete_verified_teacher_applicant(application_id,'candidate@example.test',details) is null, 'onboarding cannot replay');
  reset role;
  perform pg_temp.assert_applicant((select count(*) = 4 from auth.users), 'no duplicate Auth account created');
  perform pg_temp.assert_applicant((select role_code = 'teacher' from public.account_roles where user_id = applicant_id), 'teacher role granted only during admin onboarding');
end;
$$;

rollback;
