insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('finance-receipts','finance-receipts',false,262144,array['image/jpeg','image/png','application/pdf']);

create function public.finance_receipt_insert_allowed(p_name text)
returns boolean language plpgsql volatile security definer set search_path='' as $$
begin
  if not exists(select 1 from finance.flags where electronic_receipts)
    or not exists(select 1 from finance.orders o where o.payer=auth.uid() and finance.student_scope(auth.uid(),o.student)
      and o.cancelled_at is null and o.payable_minor>0 and p_name=o.payer::text||'/'||o.id::text||'/receipt')
  then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended('finance.receipts.capacity',0));
  return (select count(*) from storage.objects where bucket_id='finance-receipts')<256;
end;
$$;

create function public.finance_receipt_read_allowed(p_name text)
returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from finance.orders o where p_name=o.payer::text||'/'||o.id::text||'/receipt'
   and ((o.payer=auth.uid() and finance.student_scope(auth.uid(),o.student))
     or (exists(select 1 from finance.claims c where c.order_id=o.id and c.receipt_key=p_name)
       and (finance.allowed(auth.uid(),o.course,'confirm')
         or (finance.allowed(auth.uid(),o.course,'review') and liveschool_internal.messaging_active(auth.uid(),array['owner','admin']))))));
$$;

revoke all on function public.finance_receipt_insert_allowed(text),public.finance_receipt_read_allowed(text) from public,anon,authenticated;
grant execute on function public.finance_receipt_insert_allowed(text),public.finance_receipt_read_allowed(text) to authenticated;
create policy "Finance receipt upload" on storage.objects for insert to authenticated
with check (bucket_id='finance-receipts' and public.finance_receipt_insert_allowed(name));
create policy "Finance receipt scoped read" on storage.objects for select to authenticated
using (bucket_id='finance-receipts' and public.finance_receipt_read_allowed(name));
