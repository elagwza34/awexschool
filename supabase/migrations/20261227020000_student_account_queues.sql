-- Additive admin read model. Decisions continue through the existing review functions.
create function public.admin_student_requests(p_view text, p_state text, p_term text, p_skip integer, p_take integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid:=auth.uid(); result jsonb;
begin
 if not coalesce(liveschool_internal.active_request_account() and liveschool_internal.assurance_ok()
    and liveschool_internal.messaging_active(a,array['admin']),false) then raise insufficient_privilege; end if;
 with family as (
   select r.id,r.opened,r.closed,r.decision,r.removing,r.student,r.guardian,
      s.display_name student_name,g.display_name guardian_name,i.new_student,c.cleared_at
   from liveschool_internal.family_requests r
   join public.profiles g on g.user_id=r.guardian
   left join public.profiles s on s.user_id=r.student
   left join liveschool_internal.family_intake i on i.request=r.id
   left join liveschool_internal.student_clearances c on c.request=r.id
   where r.paired is not null and a<>r.guardian and a is distinct from r.student
     and (r.closed is null or r.decision is not null)
 ), requests as (
   select id,'registrations' as section,opened as created,guardian_name as person,
     case when cleared_at is not null then true else decision end as decision,
     student_name,guardian_name,student,guardian,removing
   from family where new_student
   union all
   select id,'guardians',coalesce(cleared_at,opened),coalesce(student_name,guardian_name),decision,
      student_name,guardian_name,student,guardian,removing
   from family where not coalesce(new_student,false) or cleared_at is not null
   union all
   select o.id,case when o.kind='learner_record' then 'changes' else 'closures' end,
      o.submitted,p.display_name,o.decision,p.display_name,null,p.user_id,null,false
   from liveschool_internal.operational_requests o
   join public.profiles p on p.user_id=coalesce(o.student,o.actor)
   where o.kind in ('learner_record','student_closure') and a<>o.actor and a<>p.user_id
     and not (a=any(o.excluded_staff))
 ), filtered as (
   select * from requests where (section=p_view or (p_view='lookup' and id::text=p_term))
     and case p_state when 'pending' then decision is null when 'approved' then decision is true
         when 'rejected' then decision is false else true end
     and (coalesce(p_term,'')='' or strpos(lower(concat_ws(' ',person,student_name,guardian_name,id)),
        lower(left(p_term,100)))>0)
 ), page as (
    select * from filtered order by (decision is null) desc,created desc,id
    offset greatest(0,p_skip) limit least(100,greatest(1,p_take))
 ), details as (
    select q.*,o.body,o.reply,k.executed_at,
      case when q.section='closures' and q.decision is null then liveschool_internal.student_holds(q.student) end holds,
      case when q.decision is null then i.contact end contact,i.relation,i.new_student,
      c.prior_name,c.new_name,g.name grade,b.name prior_grade,
      case when q.decision is null then d.official end official,
      case when q.decision is null then d.birth end birth,
      case when q.decision is null then d.track end track
    from page q
    left join liveschool_internal.family_intake i on i.request=q.id and q.section in ('registrations','guardians')
    left join liveschool_internal.operational_requests o on o.id=q.id and q.section in ('changes','closures')
    left join liveschool_internal.closure_checks k on k.request=o.id
    left join liveschool_internal.learner_changes c on c.request=o.id and c.student=q.student
    left join liveschool_internal.learner_changes prior on prior.request=c.prior_version and prior.student=c.student
    left join public.grades g on g.id=c.grade
    left join public.grades b on b.id=prior.grade
    left join liveschool_internal.learner_details d on d.request=c.request
 )
 select jsonb_build_object('counts',(select jsonb_object_agg(section,n) from
   (select section,count(*) n from requests where decision is null group by section) totals),
   'total',(select count(*) from filtered),
   'rows',coalesce((select jsonb_agg(to_jsonb(t) order by (decision is null) desc,created desc,id) from details t),'[]'))
 into result;
 return result;
end $$;
revoke all on function public.admin_student_requests(text,text,text,integer,integer) from public,anon,service_role;
grant execute on function public.admin_student_requests(text,text,text,integer,integer) to authenticated;

-- Edit only a student's display name. Never override pending corrections or change login details.
create function public.admin_student_name(p_student uuid,p_previous text,p_name text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not coalesce(liveschool_internal.active_request_account() and liveschool_internal.assurance_ok()
    and liveschool_internal.messaging_active(auth.uid(),array['admin']) and auth.uid()<>p_student,false)
 then raise insufficient_privilege; end if;
 if p_name is null or length(btrim(p_name)) not between 2 and 80 or p_name~'[[:cntrl:]]' then return false; end if;
 perform 1 from public.profiles where user_id=p_student and display_name=p_previous for update;
 if not found or not exists(select from public.account_roles where user_id=p_student and role_code='student')
 or exists(select from public.account_roles where user_id=p_student and role_code<>'student')
 or exists(select from liveschool_internal.operational_requests where student=p_student and kind='learner_record' and decision is null)
 then return false; end if;
 update public.profiles set display_name=btrim(p_name) where user_id=p_student and display_name=p_previous and status='active';
 return found;
end $$;
revoke all on function public.admin_student_name(uuid,text,text) from public,anon,service_role;
grant execute on function public.admin_student_name(uuid,text,text) to authenticated;
notify pgrst,'reload schema';
