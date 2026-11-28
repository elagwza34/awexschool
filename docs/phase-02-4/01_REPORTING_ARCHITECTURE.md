# Reporting architecture

Production baseline is commit a67ac78 and 37 database migrations.

Use bounded, authenticated database aggregates. Derive the caller from the JWT, derive access from current academic relationships and explicit staff delegations, and apply the same authorization before aggregation, filtering, drill-down, or export. Reuse existing finance report RPCs and their ledger definitions. Use a single query per report and avoid privileged application clients and shared caches.

Sequence work by domain: Site Lock regression and Storage capacity, source inventory and scoped data contracts, executive and academic reports, finance and operational reporting, filters and exports, then isolated regression and authenticated production verification. Keep unavailable or incomplete source data explicit.

## Existing behavior

The shared Admin dashboard issues one service-role exact-count query per card, including repeated scans of profiles, courses, enrollments and teacher applications. The new reporting path should batch counts per source after applying the reporting scope. Review existing Admin dashboard access separately when wiring delegated reports so an analytics permission does not implicitly grant platform-wide totals.

Use the existing finance delegation and reporting RPCs for monetary data. Exam reporting should use releases and attempts with the existing academic scope and release rules. Reporting does not need a new Realtime subscription.
