# Production acceptance

Starting production baseline is ef18714 with 38 migrations. No new messaging schema is required for these routing changes. The production backup waiver remains in effect.

Hostinger confirmed deployment of b214b7d. The live audit recorded 140 route checks across all eight roles. The Student and Teacher sessions verified one persisted QA text, a live unread update, a message notification, refresh, and persisted read status. An unrelated Student was denied its content. The QA course and group were retired again, and Auth verified all ten dedicated accounts banned. No migration or redeployment was initiated by this audit.

## Final functional release

Hostinger completed deployment of faa842a3e6348d63a6c8a7bd9176ee5827c0cd2c. The live control run passed 57 scenarios across all eight roles, including the six legacy aliases, notification links, browser back and refresh, invalid or repeated identifiers, cross-account denial, and scoped settings controls. The detailed control matrix is [here](10_CONTROL_ACCEPTANCE.md).

All ten dedicated QA accounts were verified retired. The synthetic course returned to draft and its group became inactive. Production remained at 38 migrations and receipt uploads stayed disabled. Guest home and Messages requests still returned HTTP 401 under Site Lock.
