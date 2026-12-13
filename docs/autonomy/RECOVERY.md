# JIWAR · recovery index

**Generation 2 · W09 handover / W10 guest projection · 2026-12-13 23:52 UTC**
Canonical reference: [recovery/g2-w03-integration](https://github.com/yamanradwan1-rgb/JIWAR/blob/recovery/g2-w03-integration/docs/autonomy/RECOVERY.md). Prime is the sole writer. Read [AGENTS](../../AGENTS.md), [the operating index](README.md), the matching role histories and remote refs before claiming work. Compare current remote heads to these pins; never reset a newer one. This branch is a recovery candidate, not a release or deployment channel.

## Latest verified Generation 2 checkpoints before this update

| Role | Branch | Last completed publication |
|---|---|---|
| Prime | recovery/g2-w03-integration | cf980d69e7687687960e24a1b20530368ab1542b |
| Prime identity | recovery/g2-w06-identity | c8489f36dc91d2ba63a297e6bbd2f08ed7f03e94 |
| Worker 1 | recovery/g2-w09-guest-access | d6f7740162f67b287a1b1b5444b3fb56010fafeb |
| Worker 1 roster | recovery/g2-w08-roster | fe5b25be30841c37108e8d31fb7246ba7132aa0e |
| Worker 1 staff | recovery/g2-w07-staff | 5b6c67602f12f3d5ff28334c00b048889c4e3141 |
| Worker 1 store | recovery/g2-w05-store | fdaeba55a46aa7a944fd5a4a757c39642cbef9ed |
| Worker 2 | recovery/g2-w09-reception | e7a26e3a0f3d27e02b53516b4bce1a2b2233c176 |
| Worker 2 office | recovery/g2-w07-office | faaf81e7875c2ad31754ba0213a84ee94b3549d4 |
| Worker 2 boundary | recovery/g2-w06-session-boundary | 1aa895c34578658fddf40ce21471481d63a527b3 |
| Worker 2 session client | recovery/g2-w06-session-client | aafb578b308ac56c5943908b27c068cb9f3d8a69 |
| Prime CI | recovery/g2-ci | e31828bcb66ab2e851a1597cb173b302b233b569 |
| Prime database | recovery/g2-w05-database | 454480f4edd393650a4b0359d80d39555872f642 |

Last integrated candidate and code rollback before 008: cf980d69e7687687960e24a1b20530368ab1542b. Before QR: d39672fed4b629103dc9e9877c269315202850d2. Before 007: cdd67bd2ed7241f6cfb354422eb2ce99dd7d3ce1. Restore the matching database separately. Before staff roster: 6d9506be96ddc23f4615d1875c1532af206c6029. Before office host: 8ea0edda693cca0c9acc087396479a2a1cdc0d9f. Before office HTTPS: 9cd0937873af065748ffadd155fe3db4da256405. Before 005: 4a5632c53b285ab41e702cafbcaa86a3086e4b59. Before 004 and the browser boundary: 8845b9f3f281ae0e3d0d3288fef3b9e0aaba49da. Before 003: 55a0aca4b168c7b2fcee457cfd500c08bdabf16a. Before the session client: d0838931c84c9452643398c744e1d064912ad08b. Before 002: 726ba5377d36c4bfd03bc1a6ea58ae7ed7996fd8. Before 001: 51ac6ad4d5597ca1de22c457fdcfe7eab65857ba. Before client integration: f2f213d54fe64f9e7d20d9b247433011851ff27d. Before the reload fix: 213efdf9e44fb9e0db8a327fa85f9bdb8031362f. Before W04 server work: 1d6ab0dba32e52e6aa49ff0798e9870b23413dd1. Before the CI / preparation merge: 45d95b193089a09f83bb698d6ea3d04a26545f10. Before the review merge: 9fd8a402b854f5ff763a63439fc8051a1788b14a. Original G1 history merge and pre-C2 rollback: 0ac3fecfa9ff9ba1f30ca55e4f0370f5e693e90e. All G1 tips below are ancestors. This is not a release. No unresolved failed G2 push at this update; all listed G2 role tips have been fetched with matching trees. Private preparation remains separate.

## Original read-only handoff

| Role | Existing read-only source | Commit |
|---|---|---|
| Prime | checkpoint/w03-transaction | e393e962dfff73f2e162c8b6c2e292e3445d0b73 |
| Worker 1 | checkpoint/w03-review-build | 16ec2fd4bd5dc89c6c00236494d8c6ac2c21b7b5 |
| Worker 2 | checkpoint/w03-preview | e3f8a3a6b32509d6bd948d5f6a0e426ca19f71a5 |

Last common integrated application and rollback: public-baseline-20261213, main and integration at f3ab5182dfe1de64e681cf0b9f6ae8843041031f. Preserve all three newer histories separately. Last accepted wave: [W02, supervised local scope only](evidence/W02-result.md). No unattended or off-host continuity proven.

## Recovery incident and reservations

The previous sessions stopped. All 18 published branches and one tag were read; a mirror restoration checked all 79 commits, reachable from the three tips above. No newer published input was found at initial reconciliation. Previous private worktrees, actual reservations, unpublished work, evidence folders and pending uploads were not available to this team. Their absence here does not prove they never existed. Do not reuse prior leases or infer current authority from old assignments. G2 uses separate workspaces and new branch names only.

| Role | Task and exclusive destination | Next eligible action / reviewer |
|---|---|---|
| Prime | G2-W09-BRIDGE → G2-W10-HOME · recovery/g2-w03-integration | Verify the combined checkpoint and CI, then validate effective property content against a live guest and separately review room cards. |
| Worker 1 | G2-W09-PMS-PREP → G2-W10-HOME-R · isolated read contract, separate review | Keep manual and fake sources non-authoritative. Review the guest projection independently; no live integration. |
| Worker 2 | G2-W09-QR-FE → G2-W09-HANDOVER-UI · recovery/g2-w09-room-card-ui | Transfer the isolated card and print work to the verified combined base, then add explicit desk handover on its own pin. |

[W04 boundary evidence](evidence/W04-boundaries.md): server and guard scoped reviews complete. [Frontend review](evidence/W04-integrated.md): language correction passed seven new cases. Complete first run 255/277; 10 photography failures and 12 environment blocks. No skips or retries. Separate 12/12 launch diagnostic passed. Frontend recovery branch recovery/g2-w04-frontend at 2ee9ebbc1c55015eab03fc9120e5c965f18271f2 is a parent of the client. The two preparation commits a2ad00a4 and 781122a9 remain preserved in 1d6ab0d; the source branches above preserve both parents.

No simultaneous writers on a task. Only Prime publishes, verifying each canonical SHA. The first G2 index checkpoint c63aec9 preceded integration; no G1 push can be inferred pending or completed from a missing ledger. Match the branch above to the last completed checkpoint, not to a hash embedded in its own commit.

## Acceptance and remaining work

- W00: 270 browser cases, 237 passed, 21 failed after launch, 12 blocked, zero skips or automatic retries. Separate diagnostics passed 12 with another executable, 10 on repeat and one timing case on compiled output. **Not** a single green run. Ten photography cases are unresolved; 21 private reference images stay out of public Git. Only rights-cleared replacements are eligible.
- W01: retain S01–S24 and existing reviewed mappings. W02 remains local; do not re-run planning or infer service durability.
- W03-C **historical RETURN retained**: [RC-04](https://github.com/yamanradwan1-rgb/JIWAR/blob/16ec2fd4bd5dc89c6c00236494d8c6ac2c21b7b5/docs/autonomy/memory/worker-1/review.md). Four invalid samples passed the old layout test. The [C2 correction](evidence/W03-build.md) was [independently verified](evidence/W03-build-review.md) for this build only. All ten invalid controls refused; two clean runs accepted.
- [G passed independent local review](evidence/W03-integrity-review.md), [V passed local review](evidence/W03-preview-review.md) on an actual operator decision, and [T passed isolated review](evidence/W03-transaction-review.md). These scopes do not replace product testing. Worker 1 also tested two loopback PostgreSQL 17.12 clients, transaction visibility, commit/rollback and restart on synthetic rows only.
- W03 is **not fully accepted**. The local demo proof is complete for these fixed inputs only. The isolated [hosted CI run](https://github.com/yamanradwan1-rgb/JIWAR/actions/runs/49109840815) passed at e3477d65. The [integrated CI run](https://github.com/yamanradwan1-rgb/JIWAR/actions/runs/49110101553) passed on 1d6ab0d. Recheck new commits separately. A real shared private Preview, enforced review and required checks, branch protection and unattended continuity remain unverified. Keep these blocked from promotion. No production. No owner decision required to continue isolated product work. Escalate actual permission gaps before changing account-level controls or an existing service.
- W04 typed browser boundary reviewed independently with the real service policy in an in-memory test only. [W05 database bootstrap](evidence/W05-database.md) passed independent isolated review. [Client CI](https://github.com/yamanradwan1-rgb/JIWAR/actions/runs/49112278877) passed at 51ac6ad4. [Store, prior schema upgrade and database restore](evidence/W05-service-store.md) passed within the documented synthetic scope. [Store CI](https://github.com/yamanradwan1-rgb/JIWAR/actions/runs/49113252902) passed at d0838931, without a PostgreSQL cluster or full browser run. Open: external identity, staff grants, stay proofs, menu routing, real HTTP and cross-surface testing. No live identity provider or account changes authorized. No W04/W05 wave sign-off, operational session, hosted data service or production deployment.
- Known issues: 30 media misses across three URLs in the W03 sample; both historical Arabic reload failures reproduced before repair. Current photo and launcher findings remain open. No historical tests weakened. Preserve photos outside Git.
- [W06 client review](memory/prime/review.md): two audiences, strict projection and explicit sign-out acknowledgement through an injected transport. Not login, authorization or a real account. [Local 003](evidence/W06-identity.md) passed independent checks after returning an ambiguous timestamp at withdrawal. Combined [integration checks](memory/prime/integration.md) include 17/17 PostgreSQL, 38/38 contract and 34/34 boundary cases. No real provider, account, guest session, hotel permission or operational UI certified.
- [Prior identity hosted CI](https://github.com/yamanradwan1-rgb/JIWAR/actions/runs/49114539435) passed at 8845b9f3. [004](evidence/W07-staff.md) and [session UI](memory/prime/review.md) together passed 22 PostgreSQL groups, 46 contract and 34 boundary tests locally. No external IdP or operational sign-in. The [004 hosted check](https://github.com/yamanradwan1-rgb/JIWAR/actions/runs/49115795249) passed. [005](evidence/W07-properties.md) passed 6/6 independent checks after an issuer/projector role return. No unconfirmed old branch writes.
- [Local office API](evidence/W07-transport.md) includes real HTTPS and PostgreSQL under synthetic identity. 28/28 PG groups locally on this API; 26/26 on the prior [isolated CI trial](https://github.com/yamanradwan1-rgb/JIWAR/actions/runs/49116224896). No owner action needed for local work; independently approve the provider, private hosting, rights-cleared photography and hotel policies before their dependent gates.
- [Office review](memory/prime/review.md): [hosted API CI](https://github.com/yamanradwan1-rgb/JIWAR/actions/runs/49116673559) at 8ea0edda ran 28 PostgreSQL groups. Local bilingual [editor](evidence/W07-office.md) integrated with separate asset host and tested end to end on synthetic staff sessions. Incoming [006](https://github.com/yamanradwan1-rgb/JIWAR/blob/fe5b25be30841c37108e8d31fb7246ba7132aa0e/docs/autonomy/evidence/W08-roster.md) retested after the authorized resume. No customer access, guest activation or operational sign-in implied.
- [G2 roster integration](memory/prime/integration.md) combines 6d9506be and fe5b25be: 35/35 local database groups, 55/55 contracts, 34/34 boundaries, 1/1 separate office browser check. No unpushed project changes found on resuming. Remaining W08 work includes onboarding, management UX and live event delivery. [Hosted roster CI](https://github.com/yamanradwan1-rgb/JIWAR/actions/runs/49178922337) also passed with 35 PostgreSQL groups.
- [W09 reception](evidence/W09-stays.md): 007 server and staff HTTPS route reviewed independently. First full check 41/42; corrected test-only shutdown and added the failing control. Fresh local suite passed 43/43 PostgreSQL, 58/58 contracts, 34/34 boundary and 1/1 existing office browser checks. This does not include the front desk panel, printable code, personal guest activation, real PMS or W12. Verified role checkpoints above have no pending pushes. New role work remains isolated until publication and independent review. No additional owner decision needed for this local synthetic scope.
- [Room-card review](memory/prime/review.md) and [hosted 007 check](https://github.com/yamanradwan1-rgb/JIWAR/actions/runs/49180320314). The independent decoder confirmed the public locator matches the authorized room. Printing, activation and a guest portal are separate pending gates. No external issuer or hosting has been activated.
- [Combined desk, activation and 008](evidence/W09-handover.md) after scoped reviews: 53/53 local PostgreSQL, 67/67 contracts and 2/2 local office browser cases. The guest browser, trusted identity verification at a hotel and W12 are not proven. No pending pushes for listed role pins. UI and later preparatory trials are separate until approved. No real hotel integration is permitted.
