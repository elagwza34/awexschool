begin;
set local lock_timeout = '3s';

-- Verification and activation must either both succeed or both roll back.
create function public.approve_teacher_documents(p_application uuid, p_start date, p_grades text[])
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  reviewer uuid := auth.uid();
  app public.teacher_applications%rowtype;
  applicant uuid;
  eligible text[];
  previous_start date;
  activated uuid;
begin
  if reviewer is null or not coalesce(liveschool_internal.has_active_role(reviewer,array['admin']),false)
    or not exists(select from auth.users where id=reviewer and (banned_until is null or banned_until <= now()))
  then raise exception 'admin_required' using errcode='42501'; end if;

  select * into strict app from public.teacher_applications where id=p_application for update;
  applicant := (app.details->>'verified_applicant')::uuid;
  if app.status is distinct from 'accepted' or app.teacher_user_id is not null or app.requester_id is not null
    or applicant is null or applicant=reviewer or p_start is null or not isfinite(p_start)
    or not exists(select from auth.users where id=applicant and (banned_until is null or banned_until <= now()) for share)
  then raise exception 'invalid_applicant'; end if;

  perform 1 from public.teacher_intake_records a
    join public.teacher_intake_records r on r.reference=a.reference and r.kind='review'
    join public.teacher_intake_records i on i.reference=a.reference and i.kind='identity'
    where a.reference=app.id and a.kind='application' and a.actor=applicant and i.actor=applicant
      and length(btrim(r.details->>'agreement'))>0
      and (i.details->>'acceptedVersion')::timestamptz=r.created_at
      and length(i.files#>>'{card,body}')>0 and length(i.files#>>'{degree,body}')>0
    for share of a,r,i;
  if not found then raise exception 'missing_evidence'; end if;

  -- Do not silently discard a requested grade when the catalog has changed.
  select array_agg(distinct g.id order by g.id) into eligible
    from jsonb_array_elements_text(app.details->'grades') g(id)
    join public.subjects s on s.id=app.subject_id and s.active
    where exists(select from public.grade_subjects l where l.subject_id=s.id
      and l.academic_year=2026 and l.grade_id=g.id and l.branch<>'review')
    or (s.category='custom' and not exists(select from public.grade_subjects l
      where l.subject_id=s.id and l.academic_year=2026));
  if eligible is null or eligible is distinct from array(select unnest(p_grades) order by 1)
  then raise exception 'grade_scope_changed'; end if;

  select (details->>'start')::date into previous_start from public.teacher_intake_records
    where reference=app.id and kind='verified' for update;
  if not found then
    insert into public.teacher_intake_records(kind,reference,actor,details)
      values('verified',app.id,reviewer,jsonb_build_object('start',p_start,'grades',eligible));
  elsif previous_start is distinct from p_start then
    raise exception 'verification_date_changed';
  end if;

  activated := public.complete_verified_teacher_applicant(app.id,app.email,
    app.details || jsonb_build_object('fullName',app.full_name,'displayName',left(app.full_name,100),
      'subject',app.subject_id,'grades',eligible,'portrait',''));
  if activated is distinct from applicant then raise exception 'activation_failed'; end if;
  return activated;
end;
$$;
revoke all on function public.approve_teacher_documents(uuid,date,text[]) from public,anon,service_role,authenticated;
grant execute on function public.approve_teacher_documents(uuid,date,text[]) to authenticated;
notify pgrst, 'reload schema';
commit;
