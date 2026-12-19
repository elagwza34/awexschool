with known(version,fn,digest) as (values
('20261119201120','assign_created_account_role','19f4dc4e1679290b187225cbe22e54eeed65c36002a6141eba49448950bc0d86'),
('20261124010000','assign_created_account_role','19f4dc4e1679290b187225cbe22e54eeed65c36002a6141eba49448950bc0d86'),
('20261128160000','exam_save_draft','af62c749e0def3f96a4be615a4e970464334dc9bcc9e3443b64ad7584d0d0dcc'),
('20261128160000','exam_transition','e343e4c640dffc7ba1210ff0de8d774598b8c951fff09d15929369fed13bca2b'),
('20261128160000','exam_release','84282e2b313be584a362285148148d35fad8116a3c383634007d9c5a50668815'),
('20261128160000','exam_release_answers','ff71eb3f2a887c8ca21c5ea6c23fae8146eca1c6d9b1cccd105883c922cd6b82'),
('20261218091000','exam_save_draft','36dd9b15c02a0058485fba3c541b9d09a5b62686bd6570514ed8eb102220aa1b'),
('20261218091000','exam_transition','ef0031ffd689ca33dbadb5531fa8382c1a026bd4189faf6226c8a4cc1b6263ba'),
('20261218091000','exam_release','445c247bc463d6af2cbb0af140d661a463d6a5e53b9744ef4ddbf74c32c58691'),
('20261218091000','exam_release_answers','d1e258859d4c1851c10904c4db51e42f51e085649c4083d3e623cf343ae1e2d1'),
('20261219013000','exam_transition','d79d77e900ba9288d8a3732f5d8272f5be9e15e24a904e5c62d004c666c407b7'),
('20261219013000','exam_release','9ae124794754037477230a465404c1d240606587553789771a7fbfb6e24acc42'),
('20261219013000','exam_release_answers','88d3636920c3c10748066e9061e4170bcdb383bcb2c9278aa280dc6b79868d86'),
('20261219013000','exam_save_draft','6e7ef1f7a2a5234e8091b9555e0b6fd1eda99e64308d311dfc724c93eb5f604e'),
('20261219024000','exam_transition','61274f498df5b28fb193afb5e7d4b9a3d71b680a725e94e29c7a85e6f0c22b04'),
('20261219024000','exam_release','958b7cbb3dc23811160865c6f5462090b55b91adc29c80fd6a050ab5636e1e5c'),
('20261219024000','exam_save_draft','87d2a3b1625b1dfa017fd0c46f64fc07bef9d1682dacf6415a3550bfbf3ed4b5'),
('20261219034000','exam_save_draft','7f516bd901ce911eed91431631077a7277f5f3474dc94bd4072843fb7b403c8a'),
('20261219055000','assign_created_account_role','00d99200f141a8ddc2b28ab98cad8908e0ad081180c8668fbfcd6af773520711'))
select p.oid::regprocedure::text as signature, p.prosecdef as definer,
 has_function_privilege('anon',p.oid,'execute') as anonymous,
 has_function_privilege('authenticated',p.oid,'execute') as signed_in,
 has_function_privilege('service_role',p.oid,'execute') as backend,
 array(select version from known k where k.fn=p.proname and
   k.digest=encode(sha256(convert_to(replace(p.prosrc,chr(13),''),'UTF8')),'hex')
   order by version) as exact_body_versions
from pg_proc p where p.pronamespace='public'::regnamespace and p.proname in (select fn from known)
order by 1;
