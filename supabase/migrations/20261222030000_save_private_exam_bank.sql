begin;
set local lock_timeout='3s';
set local statement_timeout='15s';

-- Serialize retries by author. Never return another author's entries or any answer keys.
create function public.save_private_exam_bank(p_title text, p_questions jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  label text := btrim(p_title);
  saved uuid;
begin
  if actor is null or liveschool_internal.messaging_active(actor,array['admin','teacher']) is not true then
    raise insufficient_privilege;
  end if;
  if label is null or length(label) not between 1 and 160 or jsonb_typeof(p_questions) is distinct from 'array'
     or jsonb_array_length(p_questions) not between 1 and 200 or octet_length(p_questions::text)>600000 then
    raise invalid_parameter_value;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('private-bank:'||actor::text,0));
  select b.id into saved from academic.bank b
    where b.author=actor and b.title=label and b.questions=p_questions order by b.id limit 1;
  if saved is null then
    select b.id into strict saved from public.exam_bank(label,p_questions) b
      where b.title=label and b.questions=p_questions;
  end if;
  if not exists(select from academic.bank b where b.id=saved and b.author=actor and b.title=label and b.questions=p_questions)
    then raise exception 'bank_save_not_confirmed'; end if;
  return saved;
end;
$$;
revoke all on function public.save_private_exam_bank(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.save_private_exam_bank(text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
