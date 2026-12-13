# prime — التشغيل والتعافي

[سجل الأدوار](../README.md) · [التحديث الإلزامي](../../03-memory.md) · [بوابات القبول](../../10-verification.md)

Astra 6.3 Persistent. الكاتب الوحيد prime عند تكليفه بهذا الدور. لا تستخدم الملف لتوثيق دور آخر. سجّل تحديداً النبض والحجوزات ونتائج الأعطال والنسخ والاستعادة. وجود الملف لا يعني أن الإيجنت انطلق.

## ملخص الاستئناف الحالي

- 2026-12-13T03:10:15Z · Review pending · Prime / operations within W00-P: private snapshot, restore and baseline execution
- W00-P · FR-01…28 (inventory, not product acceptance), S01–S03. W00 exit v1: verified snapshot + restore, scoped asset and secret inventory, cloud checks, independent review. No release or deployment.
- checkpoint/w00-prime @ f3ab5182dfe1de64e681cf0b9f6ae8843041031f; exclusive from assignment through W00 handoff, manual reconciliation before resuming. No automated lease yet.
- Next: independent review, verify the canonical GitHub checkpoint, then reconcile both W00 audits.

## W00-P-operations-01 · 2026-12-13T03:04:50Z · Accepted

1. Owner-authorized W00. Reconciled clean main, both tracking refs and public-baseline-20261213 with git status, branch -avv, tag, log and worktree list; all at f3ab518. Live reference preflight pending.
2. Read AGENTS.md, docs/autonomy 00–17, indexes, S01–23, role templates, PRD 1.0 AR/EN (10 tables and 109 table rows each), brand guide, UI contract and local photo permissions.
3. Writes so far: this role record only. No runtime, data or interface change. Prime owns shared status, backlog, baseline and its own role files only.
4. Separate local worktrees, not a claim of process isolation. Worker 1 owns W00-BE data/domain gap analysis; Worker 2 owns W00-FE UI/QA and baseline browser suite. No production operations.
5. git worktree add -b checkpoint/w00-prime … HEAD; clean SHA verified. Empty role history reconciled. Cloud checks not yet executed.
6. No failed product attempts or measurements yet. Previous local results are not cloud results.
7. Worker 1 reviews Prime's W00 evidence; Prime reviews both audits. CI and reviewer acceptance pending.
8. No preview. Preserve original main and baseline; restore from verified source into a separate workspace, never discard newer work.
9. External deploy wiring, permissions and worker-independent durability unverified. Hold synchronization until checked. No sensitive material in this record.
10. Build a private bundle of the public baseline, verify in an isolated restore and run lock-based checks. Continue this role until handoff and reconcile actual references before recovery.

## W00-P-operations-02 · 2026-12-13T03:10:15Z · First evidence handoff

1. Reconciled the same base and manual reservation. [Evidence](../../evidence/W00-baseline.md) records exact commands, versions, input hashes, first failure, retry and limits.
2. FR-01–28 / S01–03; no behavior change. Verified both PRDs against the engineering matrix and inspected all 31 waves, 23 studies and the branded artwork.
3. Allowed changes: Prime lead and operations records, W00-baseline, W00-backlog and 14-status. No executable, dependency, API, data or migration changed.
4. Distinct worktrees, no claim of process isolation. Owner confirmed the scoped non-main branches do not auto-deploy. Connected GitHub owner matches origin. No GitHub settings changed.
5. git bundle verify and isolated restore: 258/258 hashes, 33/33 manifest entries. npm ci, typecheck, lint and build exited 0; 112 outputs verified. 270 cases discovered in 16 specs. Actual browser evidence still pending.
6. Default cache failed; private writable cache recovered. Native Git transport has no login for writing (dry-run only); use the authorized GitHub connector with checked tree equality and verify the live ref. Preserve local work on any mismatch.
7. Worker 1 independent review pending. No branch protection, CI or off-host durability assumed from local success.
8. No preview. Retain the original checkout and private verified bundle. Reconcile newer refs before restoring.
9. Known missing media, browser-version fallback and separate account isolation remain open. No approval for public assets or production.
10. Next: review this WIP, record synchronization result outside the commit, collect W00-BE and W00-FE, then evaluate W00-I. Manual reservation remains active.
