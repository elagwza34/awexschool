# LiveSchool UX Remediation — Production Rollout and Rollback Plan

## Rollout scope
Frontend-only UX remediation. No SQL migrations, no schema changes, no production data modifications.

## Preconditions (must be met before rollout)

1. P0 authorization incident resolved — student privilege escalation reviewed, affected student confirmed as Student only, permanent Owner Bootstrap remediation complete, transition to Admin as highest application role planned
2. Local verification passed: `npm run typecheck`, `npm run lint`, `npm test` (384/384)
3. Explicit approval to deploy (do not push to main or deploy without explicit approval)

## Rollout steps

1. **Code review** — Review all changed files in the remediation branch
2. **Local build verification** — Run `npm run build` (requires approval)
3. **Deploy to production** — Push to deployment branch triggers configured auto-deploy on Hostinger
4. **Post-deploy smoke test** — Guest routes return login gate; authenticated chat routes resolve to `/messages`; remedial class pages render for authorized roles
5. **Confirm deployed SHA** — Verify deployed commit matches the reviewed commit

## Rollback plan

### Immediate rollback (frontend-only)
If any post-deploy issue is observed:
1. Revert to the previous committed build on Hostinger
2. Confirm deployed SHA matches the previous known-good commit
3. No database rollback required (no schema/data changes)

### Extended rollback (if remedial features need to be disabled)
If remedial class functionality causes issues after deploy:
1. Restrict new remedial schedule writes at the application level
2. Keep existing schema and records (do not delete remedial data)
3. Reverting the non-null group constraint on `class_sessions` is only straightforward before remedial rows exist; after use, requires owner-reviewed preservation plan

## Production rules observed
- No production SQL executed
- No production users or records modified
- No migration history modified
- Owner manually applies all approved migrations through Supabase SQL Editor (none required here)
- No push to main or deploy without explicit approval
- No RLS or role authorization weakened

## Rollback decision authority
The owner decides when to roll back. This plan does not authorize any deployment.
