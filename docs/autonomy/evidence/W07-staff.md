# W07 · Property and department authority for a staff operation

G2-W07-STAFF, 2026-12-13 UTC. Base `c8489f36dc91d2ba63a297e6bbd2f08ed7f03e94`. This slice connects the [reference staff session](W06-identity.md) to local, time-bounded permissions. It does not create accounts, confer rights from the browser, change a guest request, or approve the complete W07/W08 waves. See [S07](../plans/S07.md), [S08](../plans/S08.md) and FR-05/08.

## What the server may do

1. A trusted server handler chooses the organization, property, department and required action. Use [withStaffGrant](../../../modules/staff/index.ts) with the runtime pool and staff session handle. Resolve an eligible department on the server; do not convert arbitrary request fields into authority. A target ID is a candidate, not proof of eligibility. Never expose the handle, membership, callback data or internal principal on error.
2. [Migration 004](../../../database/migrations/004_staff_grants.sql) adds only one row per organization, property, department and staff subject. The composite property key and global subject reference are required. The row has a positive revision, two finite half-open windows (membership and shift) in UTC epoch milliseconds, an active flag and separate permissions. Defaults deny. This migration defines neither a department directory nor a privileged editor. The administrative test seed owns revision changes. A future administration path must increment the revision atomically with any change and retain its audit.
3. [The adapter](../../../modules/staff/infrastructure/postgres.ts) locks the current staff identity, binds only the selected scope and clears the stay for this transaction. It locks active actor and requested target memberships in UUID order, then verifies active staff identities for just those subjects. Forced row security constrains the runtime role to the selected rows. In the PostgreSQL 17 trial a SELECT policy alone did not allow FOR SHARE. UPDATE on revision with scoped USING and a false WITH CHECK permits locking but no runtime revision change. This assumes a dedicated non-elevated pool, trusted parameterized server SQL and no direct client SQL.
4. [The decision](../../../modules/staff/domain/access.ts) requires the exact action on a current, on-shift assignment. Assigning requires a current target with independent fulfillment permission. Assignment, acceptance and fulfillment do not imply one another. Managing property settings and managing stays are separate, and require recent MFA even for the test office read. This is a conservative trial setting, not an approved hotel rule.
5. Recheck after membership locks **before** invoking the server's read/lock callback. Recheck after the resource lock **before** applying the result. Each check evaluates session, assurance, actor and target at one database decision instant returned by [authorizeSession](../../../modules/identity/infrastructure/sessions.ts); no browser or application clock. The resource callback must scope and lock all dependent rows without mutation. The apply callback must check resource identity, expected revision and business rules before changing anything on the same transaction. Neither may send a response, perform external work or assume a retry is impossible. A late refusal rolls back. Database errors and uncertain commit outcomes propagate to the operation owner for reconciliation, not a claim of success.

## Reproduction

Use [the isolated database setup](W05-database.md#reproduce-only-on-a-disposable-test-host) and [003 role requirements](W06-identity.md). No existing connection, provider, hotel or personal data. Linux x86-64, Node 24.24.0, npm 11.21.3, pg 8.23.1 and PostgreSQL 17.12. A prefilled lock-matched cache was used with the optional offline flag here.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run typecheck
npm run lint
npm run test:contracts
npm run test:boundaries
npm run test:database
npm run build
```

- Clean install: 197 packages; existing ESLint 9 deprecation warning. Type check, lint and build passed. 22/22 contracts including [three new pure checks](../../../tests/contracts/staff-grants.test.ts), 34/34 architecture cases; 78 sources, 349 import pairs, 296 runtime pairs, 84 established exceptions, zero new violations. All 112 built browser files (4,562,825 bytes) matched the independent W03 output by relative path, size and SHA-256. This is not a browser run, CI or a preview update.
- 22/22 database groups passed in 55.39 seconds, no skips or test retries. Four database, seven identity, six service-store and [five staff groups](../../../tests/integration/staff-grants.test.ts). Private result SHA-256 `d244b559111f56da7bc0c935601d817bd71e37c322b0f8a5932f2f91dfaec86d`.
- Synthetic data: two organizations with a reused property name, two local properties in the first organization and independent departments. Same connection after success and failure sees no grants without a scope or in guest scope. A lock-only revision update failed with 42501; the original revisions remained. Withdrawal in one property did not disable another. Reinstatement returned the new revision, not a cached grant. Global deactivation invalidated both target eligibility and the subject's own session.
- A single factor, stale MFA and unrelated management or operations permissions do not authorize a sensitive action. Controlled delays of 550 ms across 500 ms remaining lifetimes caused distinct refusals for the target shift, recent MFA and session expiration. No apply occurred.
- For both actor and target, ten withdrawals first and ten actions first: 40 orderings with real PostgreSQL blocking PIDs. Withdrawal first denied; action first permitted one synthetic insert before withdrawal. The independent observer saw exactly 20 total effects, no later writes using an inactive grant. Mutating the caller's selection while queued could not redirect either party. This tests authority, not actual assignment or notification.
- Separate private upgrade smoke: start on 003 with a synthetic staff session and an existing guest draft at revision 7. Two concurrent migration runners applied 004 once. Three bad foreign keys, three invalid revision/window bounds and a duplicate were rejected. A default grant and an active grant without the action both denied. After an explicit grant at revision 3, restart retained the session, grant and old guest draft, with no visibility of that draft in staff scope. Migration replay was empty. Script/result SHA-256: `28ed85f69afb77c66aca7ee077e233ee5db3462c3a625e3ff61113e1858f732f` / `4c2b2fc4b01fb7334a2f69c14aa3c5fb12fc8d390d35a72f98778cad492876e5`.

## Failure retained and handoff

Initial private management tests found the office action absent in the decision and schema (2/3 pure checks, missing column 42703). After introducing the separate flags, the first implementation still invoked the server's resource-lock callback once when recent MFA expired **during a real membership lock wait**. It did not execute the change, but should not have entered the read callback at all. The new decision-instant test also failed because that timestamp was not available. [Identity test](../../../tests/integration/identity.test.ts) now brackets the server-only value by database observations and checks that the display response is unchanged. Both focused checks passed after correction. Private SHA-256 evidence:

- Membership wait failure: `3f43b0301d437bba05ca716e50f471b7a20abf07982d25d79501a13ec7ba5265`.
- Missing server instant: `89390477031d8f7181111affae9eac71942882a12e15ce20a62a40eec3e84f4f`.
- Corrected pair: `fe0a27669390293c63c60763e50850f09527eefa7d58e1665b41e47a0fcca6dc`.

004 SHA-256 `5955ac9775d3721307b7d74a1fecab7ddf96bf9d7fac18291b92f6df60eb3905`; adapter `e1edebe1fd466cd0b72fd4996446abfd41c93901ba50316806fd3b6085497f80`. Earlier migrations unchanged. Retain the isolated branch for review; code rollback uses the base above. Do not edit an applied migration or remove data. Repair forward or restore an independently validated, reconciled snapshot under authorization.

Open: Prime's independent review and integrated recheck, property configuration and background work, actual staff role administration and shift changes, guest activation, resource-specific rules and durable staff actions, real identity verification, HTTP and bilingual browser flow, external revocation timing, representative capacity and deployment readiness.
