do $$
begin
 if to_regclass('finance.receipt_lines') is not null or to_regclass('finance.bookings') is null
    or to_regprocedure('finance.immutable()') is null
    or to_regprocedure('public.finance_submit_payment(uuid,uuid,text,uuid,text)') is null
    or to_regprocedure('public.finance_review_payment(uuid,text)') is null
    or to_regprocedure('public.finance_settle_payment(uuid,boolean,bigint,text)') is null
 then raise exception 'collection dependencies or target differ';end if;
end $$;
