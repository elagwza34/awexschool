create role authenticator nologin;
create table auth.mfa_factors(user_id uuid, factor_type text, status text);
