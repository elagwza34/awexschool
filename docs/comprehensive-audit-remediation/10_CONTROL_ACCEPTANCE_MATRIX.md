# Control acceptance matrix

The audit detected 785 static JSX control candidates. Applying the same matcher to the candidate counted 793 candidates across 121 source files. Static candidates are source locations, not runtime controls. The updated live authenticated pass, fail and blocked counts are unavailable because the candidate has not been deployed.

| Control group | Current evidence | Result |
|---|---|---|
| Finance CSV encoding, formula-like text, signed amount and range | Automated unit fixtures | PASS in isolated unit scope |
| Finance operation outcome | Server action wiring and guard contract test | PASS in static regression scope |
| Admin shared role entry and visibility | Source contract plus guest route checks | PASS in tested scope |
| Manager status link | Known-status selection tests, scoped query wiring | PASS in isolated unit scope |
| Parent selector | Unit coverage for linked, outside and repeated IDs | PASS in isolated unit scope |
| Attendance session filter | Simulated database client and scoped unit assertions | PASS in isolated unit scope |
| Cairo time fields | Winter and summer offsets, malformed values and unchanged timestamps in unit tests | PASS in isolated unit scope |
| Service activity pagination | Bounded scope and cursor contract unit evidence | PASS in isolated unit scope |
| Live authenticated changed controls | Dedicated authenticated eight-role run | BLOCKED pending release and fixtures |
| Entire historical 785-candidate inventory | 57 live scenarios on original deployment | BLOCKED for exhaustive current per-control acceptance |

Role reports describe button, link and form changes. No new count of live passed controls is inferred from these unit scenarios.

New automated acceptance: three Admin login-gate tests passed individually at 375, 768 and 1440px. They verify intended-route preservation, restricted settings visibility, RTL and viewport overflow. Assignment and learner selector unit tests verify well-formed IDs, rejection of repeated IDs and omission of enrollment reads for an unrelated learner. No new authenticated production controls were exercised.

The current revision contains 798 static candidate control locations in 121 source files. The count is an inventory measure. Live authenticated pass, fail and blocked totals remain unavailable.

The current 16-case independent Chromium run covered guest Admin protection, public course search and filters, FAQ and informational pricing interactions, protected support routes, and offline catalog semantics. All 16 passed. This adds no authenticated dashboard or database persistence claims.
