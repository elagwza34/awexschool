# Inventory snapshot

Git-tracked files at d916ca9. Audit outputs are tracked separately.

- Inventoried -> 439
- Targeted review -> 28
- Excluded from source review -> 171
- Static import scan -> 529

Total: 1167 tracked files.

546 TypeScript or JavaScript files scanned for imports. Static import traversal produced 2 back-edge cycle paths. Type-only imports and framework action references can appear in the same graph.

- `src/features/attendance/lib/admin-attendance-data.ts -> src/features/attendance/lib/reports-data.ts -> src/features/attendance/lib/admin-attendance-data.ts`
- `src/features/chat/chat-workspace.tsx -> src/features/messaging/live-chat-actions.ts -> src/features/chat/chat-workspace.tsx`

Ignored local configuration, dependencies, version-control internals, build caches and browser output sit outside manual source review. Existing examples include `.env.local`, `node_modules`, `.git`, `.next`, `out`, `test-results`, `playwright-report`, and `tsconfig.tsbuildinfo`.


## SQL migration index

The [migration index](migration-index.csv) scans all 59 canonical migration files for table, function and policy declarations and grant, revoke, security-definer and RLS clauses. It records 107 table declaration matches, 201 function declarations and 71 policy declarations. The scan counts historical definitions, replacements and textual matches. Effective privileges and live schema shape require a catalog and ledger read.

## Coverage tracker status fields

The tracker separates review status from test status. Reviewed means targeted semantic inspection. Inventoried includes static scans. Excluded identifies non-source and generated artifacts. Tested records per-file execution and outcome. Blocked records the specific check and access or loading failure. A test suite result does not certify every source file it imports. The original 1,167 paths remain the audit baseline. New files and candidate checks are recorded separately as remediation proceeds.

The local candidate adds nine project files beyond the original 1,167 tracked paths. The current CSV includes 1,176 paths. The migration index adds the new assignment archive guard for 60 total entries. Candidate results are labeled separately from the audit baseline.

The reporting continuation updates the tracker to 1,178 paths across baseline and candidate. Of these, 171 are excluded and 68 received targeted semantic review. There are 61 indexed migrations, of which 8 received targeted review. A deleted obsolete sidebar remains represented as a historical baseline path.
