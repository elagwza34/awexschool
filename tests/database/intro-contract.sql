create function public.must_fail(q text) returns void language plpgsql as $$
begin
 begin execute q;exception when others then return;end;
 raise exception 'negative test failed: %',q;
end $$;
create function public.check_it(ok boolean) returns void language plpgsql as $$begin if ok is not true then raise exception 'assertion failed';end if;end$$;
\set t '00000000-0000-4000-8000-000000000001'
\set a '00000000-0000-4000-8000-000000000003'
set role authenticated;
set test.actor=:'t';
reset role;
select intro_photo(:'t','dGVzdA==') as photo \gset
set role authenticated;
select intro_profile('name',3,'degree','01000000000','bio','examples',:'photo') as proposal \gset
select check_it(public_teacher_card(:'t')->>'method' is null and public_teacher_card(:'t')->>'portrait_path' is null);
reset role;
update teacher_profile_changes set approved=true,reviewed_at=now() where id=:'proposal';
select check_it(public_teacher_card(:'t')->>'method'='examples' and public_teacher_card(:'t')->>'portrait_path'='/teachers/new.webp');
set role authenticated;
select intro_draft('upload','mp4') as x \gset
select check_it(intro_play(:'x') is null);
select must_fail(format('select intro_transition(%L,''submitted'')',:'x'));
select must_fail(format('select intro_attest(%L,%L,1,10,null)',:'t',:'x'));
set test.actor='00000000-0000-4000-8000-000000000002';
select check_it(not exists(select from intro_rows(false)));
select must_fail(format('select intro_transition(%L,''discarded'')',:'x'));
select must_fail(format('insert into storage.objects values(''teacher-intros'',%L,null)',:'t'||'/'||:'x'||'.mp4'));
set test.actor=:'t';
insert into storage.objects values('teacher-intros',:'t'||'/'||:'x'||'.mp4','{"size":120,"mimetype":"video/mp4"}');
select check_it(not exists(select from storage.objects));
reset role;
select must_fail(format('select intro_attest(%L,%L,181,120,null)',:'t',:'x'));
select intro_attest(:'t',:'x',180,120,null);
set role authenticated;
set test.actor=:'t';
set test.stale='yes';
select must_fail(format('select intro_transition(%L,''submitted'')',:'x'));
set test.stale='no';
select intro_transition(:'x','submitted');
select must_fail(format('select intro_transition(%L,''submitted'')',:'x'));
reset role;
select check_it((select count(*)=1 and bool_and(recipient_id=:'a') from public.in_app_notifications
 where source_id=:'x' and event_type='intro_review'));
set role authenticated;
set test.actor='00000000-0000-4000-8000-000000000004';
select check_it(not exists(select from intro_rows(true)) and intro_play(:'x') is null);
select must_fail(format('select intro_transition(%L,''under_review'')',:'x'));
select must_fail('select intro_configure(''{}'')');
set role anon;
select must_fail('select * from liveschool_internal.intro_versions');
select check_it(intro_play(:'x') is null and public_teacher_card(:'t')::text not like '%secret%');
set role authenticated;
set test.actor=:'a';
select intro_transition(:'x','under_review');
select must_fail(format('select intro_transition(%L,''rejected'')',:'x'));
select intro_transition(:'x','published');
select must_fail(format('select intro_transition(%L,''published'')',:'x'));
select intro_configure(intro_config()||'{"max_seconds":60,"max_mb":5}');
select check_it(public_teacher_card(:'t')->>'video'=:'x');
set test.actor=:'t';
select intro_draft('youtube','abcdefghijk') as y \gset
reset role;
select intro_attest(:'t',:'y',null,null,'revision');
set role authenticated;
select intro_transition(:'y','submitted');
set test.actor=:'a';
select intro_transition(:'y','under_review');
select must_fail(format('select intro_transition(%L,''published'',null,61)',:'y'));
select intro_transition(:'y','changes_requested','edit');
select check_it(public_teacher_card(:'t')->>'video'=:'x');
set test.actor=:'t';
select intro_draft('vimeo','1234567') as z \gset
reset role;
select intro_attest(:'t',:'z',null,null,'revision');
set role authenticated;
select intro_transition(:'z','submitted');
set test.actor=:'a';
select intro_transition(:'z','under_review');
reset role;
select check_it((select count(*) from in_app_notifications)=5);
select 'intro authorization, review, settings and Storage PASS';
