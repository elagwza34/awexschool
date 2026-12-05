# Teacher applications

`/teachers/apply` is accessible as a guest. Applicant-only signup reserves quota in PostgreSQL using a normalized-email digest and global limits. Supabase Auth sends confirmation using the existing SMTP configuration. Submission checks the confirmed applicant on the server and uses the service-only submission RPC. It records pending status and prevents duplicate active applications. The existing admin activation procedure governs teacher privileges.

Both applications migrations have live objects. Keep the current SMTP setup and skip reapplying the SQL. Production email delivery still needs one approved inbox and a scoped production test. The current review action sends only application ID and decision status. Production has an enabled decision-notification trigger for linked requesters. Roleless intake stores no requester ID, so that path does not reach those applicants. Rejection reason and durable reviewer history are absent. Add an atomic review operation and a scoped delivery path for roleless applicants.

Production Auth settings returned email signup enabled and auto-confirmation disabled. This check confirms configuration, while a real approved inbox is needed to verify SMTP delivery.
