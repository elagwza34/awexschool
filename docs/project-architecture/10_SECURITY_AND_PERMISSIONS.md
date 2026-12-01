# Security and permissions

Enforce roles on the server as well as in the UI. Keep the Owner-only checks on platform settings, integrations and permissions. Preserve guardian, teacher, finance and messaging scope in existing policies. Site Lock lives in src/lib/security/site-access.ts and participates in the existing proxy. Maintain isolated test guards and verified TLS for operational scripts. Keep service keys, session files and database passwords outside Git.
