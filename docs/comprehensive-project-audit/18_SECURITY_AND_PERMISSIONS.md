# Security and permissions

Guest observations saw Site Lock on the live homepage and Messages. Current isolated suite checks lock administration, throttling and route gates. Prior live checks across eight roles and unrelated Student denial apply to recorded routes and identities. The approved messaging model restricts participants, relationships and staff assignments, including Owner/Admin. The private inbox provider subscribes under the authenticated account ID. Live messaging history describes delivery, notification and persistence for the tested student-teacher pair.

Read-only production metadata shows zero application tables with RLS off and directly readable by anon/authenticated. Function privileges, table grants and policy predicates are in the [catalog](16_PRODUCTION_CATALOG_EVIDENCE.md). Metadata alone leaves record isolation, revocation races and privileged APIs to individual authorization tests.

Open risks are Finance CSV text serialization (LS-006) and Manager privileged global aggregate scope (LS-008). No independent exploit attempt or production mutation was part of this audit. Disabled receipt upload and attachment routes remain protected. Review server-action validation, replay/idempotency, unsafe caching and excessive data exposure through scoped acceptance, including denied roles and stale relationships.
