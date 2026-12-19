begin read only;
do $$
begin
 if to_regclass('finance.orders') is null or to_regclass('finance.production_reviews') is null
 or to_regclass('academic.versions') is null or to_regclass('liveschool_internal.operational_requests') is null
 or to_regprocedure('public.approve_group_order(uuid,integer,time)') is null
 then raise exception 'v21_missing_dependencies'; end if;
 if to_regclass('finance.term_packages') is not null or to_regclass('academic.pair_plans') is not null
 or to_regclass('liveschool_internal.required_time') is not null or to_regprocedure('public.published_exam_scores(uuid)') is not null
 then raise exception 'v21_existing_or_partial_schema'; end if;
end $$;
select count(*) as prior_production_reviews from finance.production_reviews;
select count(*) as existing_remedial_exams from academic.exams where remedial is not null;
rollback;
