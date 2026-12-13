# JIWAR · recovery index

**Generation 2 · W03 in progress · 2026-12-13 12:18 UTC**
Canonical reference: [recovery/g2-w03-integration](https://github.com/yamanradwan1-rgb/JIWAR/blob/recovery/g2-w03-integration/docs/autonomy/RECOVERY.md). Prime is the sole writer. Read [AGENTS](../../AGENTS.md), [the operating index](README.md), the matching role histories and remote refs before claiming work. Compare current remote heads to these pins; never reset a newer one. This branch is a recovery candidate, not a release or deployment channel.

## Latest verified Generation 2 checkpoints before this update

| Role | Branch | Last completed publication |
|---|---|---|
| Prime | recovery/g2-w03-integration | 0ac3fecfa9ff9ba1f30ca55e4f0370f5e693e90e |
| Worker 1 | recovery/g2-worker1-review | 36ba3a44f9000177e5a95f83fcc3cd91989a206e |
| Worker 2 | recovery/g2-worker2-preview | fdfdb7a95f109027f7d6c58366963e663632af1b |

Last integrated candidate and pre-C2 rollback: 0ac3fecfa9ff9ba1f30ca55e4f0370f5e693e90e. All G1 tips below are ancestors. Incoming 24 and 22 paths verified exactly, no overlap. This is not a release. No unresolved failed G2 push at this update; later reviews must still be incorporated.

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
| Prime | G2-W03-C2 · recovery/g2-w03-integration | Author rerun complete; hand the correction to Worker 1. Next independently review V and recheck the integrated chain. |
| Worker 1 | G2-W03-RT · recovery/g2-worker1-review | Publish independent transaction review, then G2-W03-RC-B: revalidate the corrected build check and actual receipt. |
| Worker 2 | G2-W03-V-B · recovery/g2-worker2-preview | Re-run browser and artifact observations, separating marked fixtures from real operator decisions. |

No simultaneous writers on a task. Only Prime publishes, verifying each canonical SHA. The first G2 index checkpoint c63aec9 preceded integration; no G1 push can be inferred pending or completed from a missing ledger. Match the branch above to the last completed checkpoint, not to a hash embedded in its own commit.

## Acceptance and remaining work

- W00: 270 browser cases, 237 passed, 21 failed after launch, 12 blocked, zero skips or automatic retries. Separate diagnostics passed 12 with another executable, 10 on repeat and one timing case on compiled output. **Not** a single green run. Ten photography cases are unresolved; 21 private reference images stay out of public Git. Only rights-cleared replacements are eligible.
- W01: retain S01–S24 and existing reviewed mappings. W02 remains local; do not re-run planning or infer service durability.
- W03-C **RETURN**: [independent review RC-04](https://github.com/yamanradwan1-rgb/JIWAR/blob/16ec2fd4bd5dc89c6c00236494d8c6ac2c21b7b5/docs/autonomy/memory/worker-1/review.md). Four invalid samples passed the layout test: a trailing LF in the run field and three linked descriptors. Real build success did not validate those checks. Retain this evidence. [C2 author checks](evidence/W03-build.md) now refuse the four invalid samples. Independent decision outstanding.
- [G passed independent local review](https://github.com/yamanradwan1-rgb/JIWAR/blob/fdfdb7a95f109027f7d6c58366963e663632af1b/docs/autonomy/evidence/W03-integrity-review.md); integrate it. V and T still require integrated evidence. No reviewed C→G→V handoff yet. The [session rehearsal](evidence/W03-session.md) is not a real two-session hotel workflow. Worker 1 has now verified two loopback PostgreSQL 17.12 clients, transaction visibility, commit/rollback and restart on synthetic rows only, not product permissions or persistence.
- Pending: integrate and retest, verify CI and branch controls where supported, isolate hosted blockers, move to W04 as eligible. No production deployment. One private development Preview only; none hosted by this checkpoint. No current owner decision is needed for isolated local work. Any private access or infrastructure dependency remains unverified until evidenced.
