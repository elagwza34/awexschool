begin;
\if :{?connected_qa}
\else
\ir auto-group-setup.sql
insert into public.subjects values('science');
\endif
do $$ declare t uuid:=md5('teacher')::uuid; k uuid; item uuid:=gen_random_uuid(); evidence text:='file.pdf';
begin
 perform set_config('request.jwt.claim.sub',t::text,true);
 assert not request_specialization('p2','science',evidence);
 insert into liveschool_internal.portal_files(name,owner_id,approved,reviewed_at) values(evidence,t,true,now());
 assert request_specialization('p2','science',evidence);
 assert not request_specialization('p2','science',evidence);
 k:=(specialization_history()->0->>'id')::uuid;
 assert not review_specialization(k,true,'Self');
 assert not liveschool_internal.qualified(t,'p2','science');
 perform set_config('request.jwt.claim.sub',md5('admin')::uuid::text,true);
 assert review_specialization(k,true,'Checked');
 assert not review_specialization(k,false,'Repeat');
 perform set_config('request.jwt.claim.sub',t::text,true);
 assert liveschool_internal.qualified(t,'p2','science');
 assert not liveschool_internal.qualified(t,'wrong','science');
 assert teacher_propose_remedial(item,'Special','@'||k,'individual','Plan','Goals',current_date,current_date+2)=item;
 assert exists(select from public.remedial_classes where id=item and subject_id='science');
 assert not exists(select from public.remedial_memberships where class_id=item);
end $$;
\if :{?connected_qa}
reset role;
commit;
\else
rollback;
\endif
select 'PASS additional specialization approval, scope and isolation';
