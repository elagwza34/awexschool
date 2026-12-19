with required(routine,digest) as (values
('finance.access_allowed','23e30e0d54b5cdb991074a05146a1e69'),
('finance.activate','cee1e9ad0dd469986cfdbc26b49c1c1c'),
('public.class_session_join_url','26ce4e7d762393b37ff06397979e884e'),
('academic.eligible','7a8580a4e9a53f134b933431d5671ffc'),
('public.finance_calculate_earning','f0a47ba900fc2cdb23a2dfc6177928bf'),
('public.finance_catalog','1ce93c768fa0724e0f404ec685758e8b'),
('public.finance_place_order','81156c696f18cab8b32ac875d6ff62d5'),
('liveschool_internal.remedial_chat_member','e17519d148b2fbf7c27d65e1cbb2017a')
) select r.routine,md5(replace(p.prosrc,chr(13),''))=r.digest as match from required r left join (select n.nspname||'.'||p.proname fullname, p.prosrc from pg_proc p join pg_namespace n on n.oid=p.pronamespace)p on p.fullname=r.routine;
