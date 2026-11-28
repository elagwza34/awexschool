# Preserved exceptions

- D:/Projects-code/liveschool-release-backup-20261126 contains sensitive database recovery material.
- D:/Projects-code/liveschool-phase02-backup-20261126 contains restore rehearsal and authorization evidence.
- C:/Users/AGOZA/AppData/Local/LiveSchool-Production-Acceptance is protected production QA credential storage.
- C:/Users/AGOZA/AppData/Local/LiveSchool-Phase021-pg is a running isolated PostgreSQL cluster. Release and verification scripts there require individual review.
- D:/Projects-code/awexschool has unique uncommitted work, an unclassified WordPress asset package, and an ignored environment file. Preserve it until the work is accounted for without exposing secrets.

The duplicate checkout cleanup command was rejected by the execution environment before it ran. Its local experiment is already archived. The separate checkout, embedded WordPress preview, and local environment files remain at D:/Projects-code/awexschool.

The AppData Phase 02.2 standalone assertion SQL contains Auth fixture setup and remains private. Earlier QA scripts that read secure fixture manifests, and deployment wrappers that refer to historical external paths, were also preserved pending individual review. No current application or canonical test loads those scripts.

The preserved standalone AppData files are LiveSchool-Phase022-core-assert.sql, LiveSchool-Phase022-report-assert.sql, LiveSchool-Phase022-production.cjs, LiveSchool-Phase022-result.cjs, LiveSchool-Phase023-production.cjs, LiveSchool-Phase022-apply.ps1, and LiveSchool-Phase023-release.ps1. They are temporary historical QA and deployment helpers that include Auth fixtures, read the private credential manifest, or can issue production writes. They are outside the current application and test dependency graph.
