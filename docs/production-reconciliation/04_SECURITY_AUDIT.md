# Security audit

Application inspection shows the direct-chat send gate returns false. The current working-tree attendance and schedule readers use active student profile and role checks when resolving guardian links. Attendance still uses privileged reads, so validation of hosted policy equivalence is required before changing the client.

Guest, student, parent, teacher, customer service, support, manager, admin and owner isolation remains unverified on the hosted database. Service API visibility cannot prove session-level grants, RLS enforcement, inactive account denial, or storage privacy. No offensive testing or production business mutations were performed.

## Authorized production release

Production readback confirmed lesson completion RLS, authenticated summary RPC execution, denial to guests, lesson-ID-only insertion, and no authenticated update/delete. The SQL role test checked linked parent summary visibility without raw completion access, and admin/owner isolation from learner completion rows.
