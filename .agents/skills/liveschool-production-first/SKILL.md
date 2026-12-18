---
name: liveschool-production-first
description: Use for every LiveSchool task in D:/Projects-code/liveschool, including V2.1 implementation, Supabase changes, QA, reconciliation and Hostinger releases. Never apply this authorization to another project.
---

# LiveSchool production-first development

Apply the owner's standing instructions below only to the named project. Check for a newer revocation or narrower instruction before acting. A read-only question does not request a release. Scope writes to the requested work.

Verify both the current directory and Git root. Match the origin to `elagwza34/awexschool`, compare the intended branch with Hostinger's current deployment settings, and verify the linked Supabase reference independently before using any linked command. A push to the connected branch can deploy. Check the exact outgoing tree against the live release, including any changes delivered by archive that are absent from Git. Do not let unrelated working-tree changes enter the release.

Use the latest applicable reports under `docs/teacher-dashboard-v2/` as evidence, starting with the R08 delta (67), recovery and release gates (68–72) or their successors. Recheck live state before acting. Older owner-only SQL handoffs and one-off approval gates are historical where superseded here. Preserve outstanding technical blockers. A reversible grant change needs captured effective and direct grants, policy checks, bounded transactions, a tested recovery path and postflight. Data-changing work needs appropriate recoverable data protection. Keep destructive tests and raw recovery data isolated from live QA.

## 1. Authorized project

Project: LiveSchool

Local repository:

`D:\Projects-code\liveschool`

Production website:

`https://liveschool.awexen.com`

Production Supabase project reference:

`ttldhvtrhsaiqxddcdwa`

Deployment provider: Hostinger.

Version control: The existing verified LiveSchool GitHub repository.

Always verify the target project, repository, and deployment before executing changes.

## 2. Standing owner authorization

The project owner explicitly authorizes Codex to perform routine production implementation and verification until LiveSchool development is completed or this authorization is revoked.

This authorization includes:

- Inspecting the production database.
- Reviewing production schema, functions, grants, and RLS policies.
- Implementing approved business requirements.
- Creating necessary forward-only SQL migrations.
- Executing reviewed production migrations.
- Applying necessary database changes.
- Updating the application source code.
- Creating implementation commits.
- Pushing approved implementation changes through the established deployment workflow.
- Deploying compatible application updates to Hostinger.
- Performing controlled tests on the live website.
- Creating temporary synthetic QA accounts and records under the safeguards below.
- Verifying the actual deployed application and database state.

Do not repeatedly request approval for routine actions already covered by this authorization.

Previous project instructions requiring the owner to manually execute every migration are superseded by this production-first authorization.

This authorization does not override platform permissions or safeguards.

## 3. Production-first workflow

For every requested implementation:

1. Inspect the current implementation and production state.
2. Identify the required application and database changes.
3. Implement the changes.
4. Run appropriate local validation.
5. Prepare the recovery and compatibility checks.
6. Apply required production database migrations.
7. Deploy the compatible application update.
8. Verify the actual deployed version.
9. Perform controlled functional testing on the live website.
10. Fix confirmed defects and repeat verification.
11. Report the actual production result.

Do not stop at local implementation when the requested feature can be safely completed in production.

A migration file existing locally does not mean the production database has been updated.

A successful local build does not mean the live application has been updated.

## 4. Production database rules

Supabase production is the authoritative operational database.

For every database change:

- Inspect the actual production schema first.
- Reconcile existing manually applied and recorded migrations.
- Preserve existing user data.
- Prefer backward-compatible and additive changes.
- Use forward-only migrations.
- Maintain RLS and authorization enforcement.
- Use transactional and concurrency-safe operations.
- Verify existing dependencies.
- Prepare recovery procedures appropriate to the change.
- Check the migration result immediately after execution.

Do not blindly execute every historical migration.

Do not use production database reset commands.

Do not drop tables, truncate customer data, or perform irreversible transformations without separately documented owner approval.

Never weaken security policies merely to make a test pass.

## 5. Live testing policy

The live LiveSchool website is the primary environment for final functional verification.

Use controlled synthetic test accounts and data.

Support testing of all seven application roles:

- Admin
- Manager
- Teacher
- Student
- Parent
- Customer Service
- Support

Use least-privilege accounts, verified fixture ownership, limited test scopes, and short-lived sessions.

Before running a test suite against production, classify each test as:

- Safe read-only production test.
- Controlled synthetic-data production test.
- Unsafe or destructive test requiring isolation.

Execute all production-safe tests.

Adapt suitable tests to work with controlled synthetic fixtures.

Do not point unrestricted database-reset, destructive integration, or bulk-cleanup test suites at production.

Do not access unrelated customer records or perform real financial transactions during testing.

Do not send test notifications to real customers.

After testing:

- Disable temporary test accounts.
- Revoke test sessions through supported mechanisms.
- Verify that protected resources reject access from those accounts.
- Clean up only records created by the controlled test run.
- Preserve audit evidence.

Do not treat sign-out alone as proof that previously issued access tokens have become invalid.

## 6. Deployment and release verification

For every deployment:

- Verify the correct Git repository and target branch.
- Review the exact changes.
- Preserve unrelated work.
- Run TypeScript, lint, build, and relevant regression tests.
- Verify database compatibility.
- Record the commit SHA and build provenance.
- Deploy through the established Hostinger workflow.
- Confirm that the deployed application contains the intended changes.
- Verify relevant live routes and workflows.
- Monitor errors and investigate regressions.

Maintain a compatible rollback procedure.

Do not force-push or overwrite repository history.

## 7. Backup and recovery

Backup and recovery are mandatory parts of production engineering.

Resolve R07 using an authorized recoverable backup and a verified restoration procedure.

Resolve R08 by reconciling the actual production schema with the application requirements.

Do not repeatedly report these issues without attempting available authorized corrective actions.

Routine read-only inspection and independent safe tasks should continue while a recovery issue is being investigated.

Before production writes, verify a recovery mechanism appropriate to their risk and scope.

Do not restore over the production database without separate explicit authorization.

Protect backup contents and credentials.

Never store production backups or secrets in Git.

## 8. Security and financial protection

Preserve:

- Default-deny authorization.
- Server-side permission checks.
- RLS enforcement.
- Cross-user and cross-role isolation.
- Last-Admin protection.
- Private Storage permissions.
- Secure session management.
- Financial transaction integrity.
- Immutable audit history.
- Duplicate-operation protection.

Admin remains the highest application role.

Never restore the retired Owner role.

Production testing must not trigger actual payments, payouts, refunds, or other external financial transfers.

## 9. Approved business rules

Follow the latest approved LiveSchool specifications:

- Master Business Logic and Architecture Specification.
- Teacher Dashboard V2.0.
- Teacher Dashboard V2.1.
- All 165 BR rules.
- All 129 TD rules.
- Approved decisions OD-01 through OD-10.
- All subsequent approved owner decisions.

Continue completing missing functionality without reopening previously approved decisions.

Do not invent unresolved business policies.

## 10. Continuous implementation

Do not repeatedly stop after producing audit reports or partial implementation summaries.

When a confirmed defect is found:

1. Investigate it.
2. Implement the correction.
3. Validate the correction.
4. Apply the authorized production changes.
5. Verify the live result.

If a particular operation is genuinely blocked, continue all independent work.

Request owner intervention only when necessary for:

- Missing credentials or inaccessible accounts.
- New billable services.
- Destructive or irreversible production operations.
- Actual financial transactions.
- Unresolved business decisions.
- High-risk operations without adequate recovery protection.
- Changes outside the authorized LiveSchool project.

## 11. Definition of done

A requested functionality is complete only when:

- The required source code has been implemented.
- The production database is compatible.
- Required migrations have been executed successfully.
- The correct application version is deployed.
- Relevant live functionality has been verified.
- Authorization and data integrity are confirmed.
- Remaining limitations are explicitly documented.

Report the final result in Arabic.

Clearly distinguish:

- Implemented locally.
- Applied to production.
- Deployed.
- Verified on the live website.
- Failed.
- Blocked.

Never claim production completion based solely on local tests or documentation.
