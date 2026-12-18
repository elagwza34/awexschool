set role authenticated;
do $$
declare actor int; task uuid;
begin
  perform set_config('request.jwt.claim.sub',fixture_id(8)::text,true);
  assert (select count(*) from read_lesson_progress('parent'))=1;
  perform set_config('request.jwt.claim.sub',fixture_id(9)::text,true);
  assert (select count(*) from read_lesson_progress('parent'))=0;
  foreach actor in array array[1,3,6,4] loop
    perform set_config('request.jwt.claim.sub',fixture_id(actor)::text,true);
    assert (select count(*) from read_lesson_progress('teacher'))=0;
    assert teacher_assignment_write('create',null,fixture_id(11),p_title=>'Not allowed',p_instructions=>'No changes') is null;
    assert teacher_assignment_write('review',fixture_id(20),p_student=>fixture_id(4),p_feedback=>'Denied') is null;
  end loop;
  perform set_config('request.jwt.claim.sub',fixture_id(2)::text,true);
  assert (select array_agg(student_id) from read_lesson_progress('teacher'))=array[fixture_id(4)];
  assert teacher_assignment_write('delete',fixture_id(20)) is null;
  assert teacher_assignment_write('review',fixture_id(20),p_student=>fixture_id(5),p_feedback=>'Denied') is null;
  assert teacher_assignment_write('review',fixture_id(20),p_student=>fixture_id(4),p_feedback=>'First')=fixture_id(20);
  assert teacher_assignment_write('review',fixture_id(20),p_student=>fixture_id(4),p_feedback=>'Second')=fixture_id(20);
  task:=teacher_assignment_write('create',null,fixture_id(11),p_title=>'Group work',p_instructions=>'Read pages');
  assert task is not null;
  assert teacher_assignment_write('archive',task)=task;
  assert teacher_assignment_write('restore',task)=task;
  perform set_config('request.jwt.claim.sub',fixture_id(1)::text,true);
  assert teacher_assignment_write('edit',task,p_title=>'Denied',p_instructions=>'Not authorized') is null;
  assert teacher_assignment_write('delete',task) is null;
  begin
    perform 1 from public.assignment_review_history;
    raise exception 'unexpected read';
  exception when insufficient_privilege then null; end;
  begin
    update public.course_assignment_submissions set feedback='bypass';
    raise exception 'unexpected write';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$
declare task uuid; learner int;
begin
  assert (select count(*) from assignment_review_history)=2;
  assert (select count(*) from course_assignments)=2;
  assert (select feedback from course_assignment_submissions where student_id=fixture_id(5)) is null;
  select id into strict task from course_assignments where group_id=fixture_id(11) and title='Group work';
  foreach learner in array array[5,7] loop
    begin
      insert into course_assignment_submissions values(task,fixture_id(learner));
      raise exception 'unexpected submission';
    exception when insufficient_privilege then null; end;
  end loop;
  insert into course_assignment_submissions values(task,fixture_id(4));
  perform set_config('request.jwt.claim.sub',fixture_id(2)::text,true);
  assert teacher_assignment_write('delete',task) is null;
  update learning_groups set teacher_id=fixture_id(3) where id=fixture_id(11);
  assert teacher_assignment_write('review',task,p_student=>fixture_id(4),p_feedback=>'Revoked') is null;
  assert (select count(*) from assignment_review_history)=2;
end $$;
