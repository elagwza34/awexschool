select (select count(*) from finance.earnings) earnings,(select count(*) from finance.agreements) agreements,(select count(*) from finance.payouts) payouts,(select count(*) from finance.postings) postings,
(select array_agg(conname) from pg_constraint where conrelid in ('finance.earnings'::regclass,'finance.agreements'::regclass) and contype in ('u','c')) constraints,
(select array_agg(proname) from pg_proc where pronamespace='public'::regnamespace and proname in ('finance_set_cycle','finance_prepare_settlement','finance_agreement','finance_record_payout','finance_session_queue')),
(select count(*) from public.teacher_earnings) legacy;
