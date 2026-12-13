# Engineering queue · acceptance v1

W00 starts at `f3ab5182dfe1de64e681cf0b9f6ae8843041031f`. Until W02, reservations are
manual and exclusive through each handoff. Check the active role record, branch,
commit, outstanding changes and reviewer evidence before any recovery or reassignment.
Read the [acceptance matrix](../05-requirements.md) and [roadmap](../06-roadmap.md)
together: discovery and planning are not product verification.

| Task | Owner → reviewer | Branch / exclusive scope | Dependency and exit |
|---|---|---|---|
| W00-P | Prime → Worker 1 | checkpoint/w00-prime; Prime records, shared status and W00 baseline/backlog | Clean origin, recovery drill, inventory, npm checks, 28 FRs / 31 waves / 23 cards, sync preflight. |
| W00-BE | Worker 1 → Prime | checkpoint/w00-backend; worker-1 records and W00-backend report/probes only | Same source; trace rules, data, pricing, isolation, consistency and dependency gaps. Probes are not green production tests. |
| W00-FE | Worker 2 → Prime | checkpoint/w00-frontend; worker-2 records and W00-frontend report only | Same source; actual browser results with first failures, separate asset diagnosis, route/RTL/theme/accessibility audit. No changes to tests or product. |
| W00-TOOLS | Worker 1 → Prime | checkpoint/w00-backend; worker-1 operations and W00-tools only | After W00-P review. Verify isolated PostgreSQL availability and clean restart without system changes, real data or business schema. |
| W00-I-A-R | Worker 1 → Prime | checkpoint/w00-backend; worker-1 review only | Reproduce the [source graph](W00-architecture.md) with another parser, include Vite glob matches, detect input drift and distinguish type-only cycles. |
| W00-QA | Worker 1 → Prime | checkpoint/w00-backend; worker-1 QA record and W00-test-boundary report only | After W00-I-A-R. Check configured and strict additive coverage in an isolated copy; identify local-key initialization without altering baseline gates. |
| W00-I | Prime → Worker 2 | checkpoint/w00-integrated; reviewed W00 tips, shared evidence/status and S02 only | Three reports, exact source reconciliation, independent review, closure or explicit blockers and verified checkpoint. |

## Inventory review and next reservations · 2026-12-13 04:13 UTC

- [Worker 2 independent review](https://github.com/yamanradwan1-rgb/JIWAR/blob/b484f4d5ced769444b7b842681921ae111fd6f25/docs/autonomy/memory/worker-2/review.md): Prime dossier at
  `c4f121971d0c2e03d1af8a57aadfa148c80d82af`, W00-I-R on `checkpoint/w00-frontend`, reviewer record only.
- [Worker 1 independent review](https://github.com/yamanradwan1-rgb/JIWAR/blob/619efa10351551c60bc8d53c2ccb5848bbfc0784/docs/autonomy/memory/worker-1/review.md): [supplement](W00-supplement.md),
  SHA-256 `3b020073eaa87b33307f5455407b93dd2c696d49c19279aad54d680e2ba560e6`,
  W00-I-S-R on `checkpoint/w00-backend`, reviewer record only.
- Prime independently reviewed both author reports. Each lane preserved
  product inputs at `f3ab518`. Inventory is verified, not an integrated release.
  W00 lane ownership ends at the handoff to the following tasks.

| Task | Owner / reviewer | Branch and exclusive files under docs/autonomy |
|---|---|---|
| W01-P | Prime / Worker 1 | checkpoint/w01-prime; acceptance v1, S01, S03, S05, S08, S18, S20, S22, S23, S24, study index, shared status and Prime records. S02 is the completed inventory decision. |
| W01-BE | Worker 1 / Worker 2 | checkpoint/w01-backend; S06, S07, S09, S11, S12, S13, S16, S17, S21 and worker-1 backend record. |
| W01-FE | Worker 2 / Prime | checkpoint/w01-frontend; S04, S10, S14, S15, S19 and worker-2 frontend record. |

These reservations take effect only after verified W00 handoff and individual
acknowledgement. Branches start from the respective published lane tips.
All acknowledge the same W00 status via immutable references. Keep only one
active writing task per actor; use the designated lane's review record after
its author handoff. No merge, hosted preview or product changes in these tasks.

## Next eligible queue

**W01** requires baseline evidence. Original [card owners](../plans/README.md) remain
exclusive: Prime S01–03, S05, S08, S18, S20, S22–23; Worker 1 S06–07, S09, S11–13,
S16–17, S21; Worker 2 S04, S10, S14–15, S19. Worker 1 reviews Prime, Worker 2 reviews
Worker 1, Prime reviews Worker 2. Each lane stays on its own new branch.
Prime owns FR/NFR traceability, evidence links, conflict decisions, and shared indexes.
Reserve S24 for the newly confirmed conflict between the historical no-write
simulation test and the operational stored-receipt requirement. Keep both sets
of expectations verifiable and prevent deployment of a simulated fallback.
Include positive, negative, concurrency and recovery criteria, official sources, case
studies and explicit deferrals. W01 cannot convert a plan into a completed experiment.

| Wave gate | Intended work, beyond the three W00 tasks | Must not silently pass |
|---|---|---|
| W02 after W01 | Prime: deterministic reservations, persistence and recovery; W1: competing/stale workers; W2: runner and failure reporting | Simulate worker/supervisor interruptions, reset, expired or duplicate work, late results, red tests, conflicting changes and restoration. |
| W03 after W02 | Prime: Git and CI admission; W1: verify refused change and isolated build; W2: a single private preview | Missing permissions or auth, public preview, active deploy hooks or branch settings outside authorization. |
| W04–08 in order | Prime: module/API boundaries; W1: data, identity, properties, departments; W2: contracts, isolated staff validation | Unverified rollback, privilege change, reused-connection scope leak, unauthorized department. |
| W09–13 in order | W1: stay, catalog, command and events; W2: two independent guest/staff sessions and AR/EN journeys; Prime: integration and persisted checks | Active stay → towel request → housekeeping → completion and audit. Prove duplicate prevention, restart, lost response, revocation, second-property denial before commerce. |
| W14 → W15 + W16 → W17–21 | Hotel-owned catalog, repricing, destinations, immutable orders, campaigns, analytics, configuration and separate HQ | No settlement or unapproved connections. External modules off; price and order history survive retries. |
| W22 + W23 only if activated; W24 after W21 | Isolated gifts/partners and independent voucher lifecycle if enabled; entitlements and manual/fake PMS and POS contracts | No partner dependency for core. No real payment, room charge, vendor, fee or provider choice by implication. |
| W25–30 in order | Experience, defensive review, representative capacity, recovery, independent recheck and release candidate | No 5,000-user claim without measured representative load. No invented field evidence, release or customer-domain update. |

Each row is a **queue**, not a parallel reservation. Authorize exact paths, test inputs,
negative cases, recovery and an independent reviewer before execution. Do not attach
real guests, orders, sends or production credentials. Keep raw private evidence outside
Git; record only sanitized summaries and immutable fingerprints.
