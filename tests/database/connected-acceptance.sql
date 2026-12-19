-- Exclusively for the disposable local cluster created by test-native-contracts.ps1.
do $$ begin
  if current_database()<>'qa85_connected' or inet_server_addr() is distinct from '127.0.0.1'::inet or not current_setting('plpgsql.check_asserts')::boolean
    then raise exception 'Wrong QA target'; end if;
end $$;
\set connected_qa on
\ir paid-booking-review.sql
\ir message-hold.sql
\ir portal-files.sql
\ir service-levels.sql
\ir additional-specializations.sql
\ir v21-grades.sql
\ir connected-operations.sql
\ir assessment-commissions.sql
\ir connected-review.sql
\ir teacher-departure.sql
