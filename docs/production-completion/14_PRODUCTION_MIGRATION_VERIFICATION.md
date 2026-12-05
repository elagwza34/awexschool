# Production migration verification

Production project: `ttldhvtrhsaiqxddcdwa`. Hostinger reports completed build `01a241f3-fdb9-7223-ad03-9493cc2aaf7c` from `main` at `a25844fd2ab75239fbb8e56ff57ba379b3342e3c`.

| Owner-run migration | Read-only result |
|---|---|
| 20261201120000 remedial classes | PASS. Four tables, scoped SELECT policies, foreign keys and indexes, including the partial unique membership index. Nine expected routines, with anonymous execution denied. |
| 20261201121000 manual meetings | PASS. Private RLS-enabled table, validated URL constraint, session key/foreign key, and two authenticated RPCs. Direct client table access is denied. |
| 20261201122000 remedial messaging | PASS. Scoped chat RLS, validated class foreign key and scope check, unique class thread index, activity trigger, and preserved finance predicate. Internal remedial helpers deny direct client execution. |

All 17 normalized production function bodies match the three workspace migrations. Actual RLS predicates were read back for class, membership, thread and message selects. All three versions remain absent from the ledger. The migrations contain no backfill of existing application rows. No pre-application row snapshot was available to independently compare all existing records. The three production verification scripts ran in read-only transactions.

Standard meeting links attach to `class_sessions` and existing learning groups. Production has no remedial session relationship. A future owner-run schema change is required before attaching sessions or a roster to remedial classes safely.
