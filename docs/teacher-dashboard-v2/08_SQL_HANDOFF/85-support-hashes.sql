with expected(name,digest) as (values ('configure_service','564bf279ffd0e6c9f61c42f9253dc4fb4f389d6e5b2416ac272d663bfb9a0d66'),
('open_service_ticket','0cde3d3105602592245fd45c78f61cdb59c927f1fb8121760eaab76036f0ac84'),
('respond_resolution','464403935e64cd5a176f51ec1fbf951d327b672b009d8f4a8244a9b59175e857'),
('resolution_available','fd80eb0affabbbfb0b7b256b337c6fb6da1238fb0ef006bfab552337a2c44a4b'),
('configure_calendar','6fcfc485cfd975c86a27aeca0419447bb980ad0c491016ec6a0d2df5ea2c702e'),
('await_requester','53ed22b42d3c2e442b9b854e11cf74d8c7f5a4e921727523b01060b878628c54'),
('service_queue_controls','0ba5b5d29fcffb74189d3567b1aa9023c4d690362897a15ba2ab5ad7a527cba4'),
('configure_service_levels','97c8e1c11b1e020e701b1d5557419c6e4d1c9321c5ef5d66b2b8bc03054914ea'),
('review_service_assignment','8fdc60958590fbeaa74c378ec3acbef34791b0bdf8e792e7c27eb251a0c1228f'),
('run_service_deadlines','e1af55e6b9917898c034548242942db928a1840f7189e13e192ff5fa134e87a2'))
select count(*) signatures,count(*) filter(where encode(sha256(convert_to(replace(p.prosrc,chr(13),''),'UTF8')),'hex')=e.digest) exact_bodies from expected e left join pg_proc p on p.proname=e.name and p.pronamespace='public'::regnamespace;
