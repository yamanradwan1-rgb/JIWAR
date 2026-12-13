# JIWAR · recovery index

**Generation 2 · W03 hosted checks / independent W04 engineering · 2026-12-13 12:33 UTC**
Canonical reference: [recovery/g2-w03-integration](https://github.com/yamanradwan1-rgb/JIWAR/blob/recovery/g2-w03-integration/docs/autonomy/RECOVERY.md). Prime is the sole writer. Read [AGENTS](../../AGENTS.md), [the operating index](README.md), the matching role histories and remote refs before claiming work. Compare current remote heads to these pins; never reset a newer one. This branch is a recovery candidate, not a release or deployment channel.

## Latest verified Generation 2 checkpoints before this update

| Role | Branch | Last completed publication |
|---|---|---|
| Prime | recovery/g2-w03-integration | 45d95b193089a09f83bb698d6ea3d04a26545f10 |
| Worker 1 | recovery/g2-worker1-review | a2ad00a4c70a2f6c04f3f4e04288ca55a4c801b1 |
| Worker 2 | recovery/g2-worker2-preview | 781122a94de259aa4a296bea349f8ebc8b4ec64a |
| Prime CI | recovery/g2-ci | e3477d65c26e07587abebdd8fd5f7cf12b46ef15 |

Last integrated candidate and rollback before the CI / preparation merge: 45d95b193089a09f83bb698d6ea3d04a26545f10. Before the review merge: 9fd8a402b854f5ff763a63439fc8051a1788b14a. Original G1 history merge and pre-C2 rollback: 0ac3fecfa9ff9ba1f30ca55e4f0370f5e693e90e. All G1 tips below are ancestors. Incoming 24 and 22 paths verified exactly, no overlap. This is not a release. No unresolved failed G2 push at this update; all listed G2 role tips have been fetched with matching trees. Private preparation remains separate.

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
| Prime | G2-W04-ARCH · recovery/g2-w03-integration | Check the hosted merge result, enforce resolver-backed module boundaries and explicit typecheck coverage, then review both workers. Worker 1 reviews Prime. |
| Worker 1 | G2-W04-BE · recovery/g2-w04-backend | Versioned service intent, pure guest/staff decisions and transaction ports with synthetic unit cases. No DB claim. Prime reviews. |
| Worker 2 | G2-W04-FE · recovery/g2-w04-frontend | Correct same-entry Arabic reload only. Retain the 270 historical cases plus additive regressions. Prime reviews. |

Both implementation efforts branch from 45d95b1 with the corresponding PREP commit as second parent. Integrate only after diff and test review. No W04 implementation result credited yet.

No simultaneous writers on a task. Only Prime publishes, verifying each canonical SHA. The first G2 index checkpoint c63aec9 preceded integration; no G1 push can be inferred pending or completed from a missing ledger. Match the branch above to the last completed checkpoint, not to a hash embedded in its own commit.

## Acceptance and remaining work

- W00: 270 browser cases, 237 passed, 21 failed after launch, 12 blocked, zero skips or automatic retries. Separate diagnostics passed 12 with another executable, 10 on repeat and one timing case on compiled output. **Not** a single green run. Ten photography cases are unresolved; 21 private reference images stay out of public Git. Only rights-cleared replacements are eligible.
- W01: retain S01–S24 and existing reviewed mappings. W02 remains local; do not re-run planning or infer service durability.
- W03-C **historical RETURN retained**: [RC-04](https://github.com/yamanradwan1-rgb/JIWAR/blob/16ec2fd4bd5dc89c6c00236494d8c6ac2c21b7b5/docs/autonomy/memory/worker-1/review.md). Four invalid samples passed the old layout test. The [C2 correction](evidence/W03-build.md) was [independently verified](evidence/W03-build-review.md) for this build only. All ten invalid controls refused; two clean runs accepted.
- [G passed independent local review](evidence/W03-integrity-review.md), [V passed local review](evidence/W03-preview-review.md) on an actual operator decision, and [T passed isolated review](evidence/W03-transaction-review.md). These scopes do not replace product testing. Worker 1 also tested two loopback PostgreSQL 17.12 clients, transaction visibility, commit/rollback and restart on synthetic rows only.
- W03 is **not fully accepted**. The local demo proof is complete for these fixed inputs only. The isolated [hosted CI run](https://github.com/yamanradwan1-rgb/JIWAR/actions/runs/49109840815) passed at e3477d65. Check its successor on this branch separately. A real shared private Preview, enforced review and required checks, branch protection and unattended continuity remain unverified. Keep these blocked from promotion. No production. No owner decision required to continue isolated W04 preparation. Escalate actual permission gaps before changing account-level controls or an existing service.
- Known issues: 30 media misses across three URLs in the sample; both Arabic browser contexts reset language on reload. No historical tests weakened. Preserve photos outside Git.
