# Database architecture audit

Fresh authorized linked CLI queries reached production after the connector denied permission. The [production catalog](16_PRODUCTION_CATALOG_EVIDENCE.md) compares all 38 local versions with deployed versions and records zero differences. It contains 70 application tables, 458 columns, 360 constraints, 154 indexes, 121 non-extension functions, 41 policies including Storage, 30 visible guest/auth table grant entries, 68 trigger event rows and one view. Grants count covers those visible to the catalog query. Function entries show effective guest and authenticated execution privilege. Internal managed schemas and provider-level access are outside those counts.

Zero application tables with RLS off were directly SELECT-accessible to the checked anon/authenticated roles. This metadata check cannot establish permission correctness for every predicate or function. Completion and guardian links use primary and foreign keys. Exam and finance schemas separate authoritative event and record types. Historical migrations record declarations that may have been replaced or dropped.

Prioritize query plans behind reports, support activity and high-density assignments with realistic authorized data. Add data reconciliation per selected domain before claiming all rows are accurate. Review effective security-definer privileges, policies and real role identities alongside current DDL.

## Targeted production integrity evidence

The linked CLI returned zero unvalidated constraints in the three application schemas, zero lesson completion references without a matching lesson and zero guardian links missing either associated profile. The aggregate finance query returned zero configured offers, zero configured payment methods, zero receipt objects and one private receipt bucket. The electronic receipt flag returned false. These checks cover the exact predicates listed. Independent reconciliation of every relationship and business invariant remains open.
