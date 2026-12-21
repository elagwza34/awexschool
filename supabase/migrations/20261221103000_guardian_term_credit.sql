begin;
set local lock_timeout='3s';
set local statement_timeout='25s';

-- Use the same net collection, refund, minimum, and rounding rules as student upgrades.
do $migration$
declare body text; h text;
begin
 select pg_get_functiondef(oid),md5(replace(prosrc,chr(13),'')) into strict body,h from pg_proc
 where pronamespace='finance'::regnamespace and proname='upgrade_quote';
 if h<>'cfc18c9db349135423ee66b283e88138' then raise exception 'upgrade policy drift'; end if;
 body:=replace(body,'finance.upgrade_quote(q jsonb)','finance.guardian_upgrade(learner uuid, q jsonb)');
 body:=replace(body,'o.student=auth.uid()','o.student=learner');
 body:=replace(body,'perform 1 from finance.claims where order_id=candidate.id order by id for update;',
 $guard$
     perform 1 from finance.claims where order_id=candidate.id order by id for update;
     if not exists(select from finance.claims where order_id=candidate.id and confirmed_at is not null and submitted_by=auth.uid())
        or exists(select from finance.claims where order_id=candidate.id and confirmed_at is not null and submitted_by is distinct from auth.uid())
     then raise exception 'credit_review_required'; end if;
 $guard$);
 if position('finance.guardian_upgrade(' in body)=0 or position('o.student=learner' in body)=0
 or position('submitted_by is distinct' in body)=0 then raise exception 'credit guard not installed'; end if;
 execute body;
 select pg_get_functiondef(oid),md5(replace(prosrc,chr(13),'')) into strict body,h from pg_proc
 where pronamespace='finance'::regnamespace and proname='quote_for';
 if h<>'4a0834c6fd58260e8f87b634a83235da' then raise exception 'quote drift'; end if;
 body:=replace(body,'if p_kind=''upgrade'' and learner<>auth.uid() then raise insufficient_privilege;end if;',
 $guard$
 if p_kind='upgrade' and learner<>auth.uid() then
   if finance.matches_family_term(learner,p_package) is not true or p_offers is null
      or cardinality(p_offers)=1 then raise insufficient_privilege;end if;
   return finance.guardian_upgrade(learner,finance.quote_for(learner,p_package,
     case when cardinality(p_offers)=0 then 'term' else 'multi' end,p_offers));
 end if;
 $guard$);
 if position('finance.guardian_upgrade(' in body)=0 then raise exception 'quote guard not installed';end if;
 execute body;
end $migration$;
revoke all on function finance.guardian_upgrade(uuid,jsonb) from public,anon,authenticated,service_role;

create function public.family_upgrade_price(p_student uuid,p_package uuid,p_offers uuid[]) returns jsonb
language plpgsql security definer set search_path='' as $$
declare k uuid; q jsonb; expiry timestamptz;
begin
 if finance.matches_family_term(p_student,p_package) is not true or p_offers is null then raise insufficient_privilege;end if;
 q:=finance.quote_for(p_student,p_package,'upgrade',p_offers);
 select clock_timestamp()+make_interval(mins=>minutes) into strict expiry from finance.term_windows where package=p_package;
 insert into finance.term_quotes(student,package,snapshot,valid_until) values(p_student,p_package,q,expiry) returning id into k;
 insert into finance.family_quotes values(k,auth.uid(),p_offers);
 return jsonb_build_object('student',p_student,'offer',k,'package',p_package,'amount',q->>'term_total',
   'credit',q->>'credit','net',q->>'total','until',expiry,
   'lines',(select jsonb_agg(jsonb_build_object('offer',z->>'offer','amount',z->>'amount')) from jsonb_array_elements(q->'lines') z));
end $$;
revoke all on function public.family_upgrade_price(uuid,uuid,uuid[]) from public,anon,authenticated,service_role;
grant execute on function public.family_upgrade_price(uuid,uuid,uuid[]) to authenticated;
notify pgrst,'reload schema';
commit;
