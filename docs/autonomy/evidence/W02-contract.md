# W02 · Local supervisor experiment, protocol 1

[Study and limits](../plans/S01.md) · [Acceptance](../acceptance/README.md)
· [Execution policy](../02-operation.md) · [Role handoff](../memory/prime/operations.md)

**Scope:** supervised disposable rehearsals on one machine with exactly
three named actors. This is a test contract, not a working deployment,
an authentication service or the hotel's order store. The actors are
operator-selected labels under a shared identity, not credentials. No job
can publish, deliver a message or invoke a user-supplied program.

## Invocation and repository

One request on stdin per process, one JSON object on stdout:

```sh
python3 -I -B tooling/supervisor/cli.py "$STATE"
```

Use an absolute, initially absent STATE under a private temporary directory.
The disposable Git repo must be outside STATE. Start it with a single
baseline commit on local branch `main`. Candidate commits must be direct
children of that exact baseline; create them on a disposable test branch,
never moving the baseline except in the explicit divergence control.
A candidate adds or edits its primary JSON fixture. Only regular, non-executable
files inside the leased paths may change, never a link or deletion. Use
lowercase ASCII names such as `fixture/a.json`. Every path is relative to
the synthetic repo. All command and evidence processing stays local.

Success: exit 0, object containing `"ok":true` and operation-specific fields
below. A successful **recording** of a failed check is not a passing check.
Refusal: nonzero exit, `"ok":false` and a nonempty `error` code. No success
receipt for a refusal. Interrupted probes may instead leave no output.
Unknown fields, duplicate JSON keys, unknown commands and invalid types
must not be coerced into valid work. Use fresh private state per case.

## Initial state, clock and status

- `{"op":"init","repo":"/absolute/synthetic/repo","clock":"manual"}`
  creates STATE and returns `epoch`. `system` selects wall time; manual
  time starts at zero, **only for local fault drills**. A manual write may
  set integer `now_ms` or use the previous accepted time. Reject regression.
  Never accept an override in system mode. A lease lasts 60,000 ms and
  expires at equality. Renewal cannot extend beyond 300,000 ms from claim.
- `{"op":"status"}` returns a read-only snapshot with `epoch`, `head`
  (event chain digest), `events` (count), `mode`, `now_ms`, `ready`
  (ordered eligible IDs) and `tasks` keyed by ID. Read-only status may
  supply `now_ms` on a manual ledger for projection only. Status must
  not create files or advance the ledger. `{"op":"history"}` returns
  ordered `events` as objects with `seq`, `op`, `task`, `at_ms` and `digest`.
- Private files: `ledger.sqlite` and `evidence/<sha256>.json`. Missing
  or altered referenced evidence, a changed recorded base or a damaged
  event chain must not yield a passing status or review. Unindexed files
  are not evidence. Do not run tests against a project checkout.

## Write envelope

Except for init and restore, every write requires `op`, `actor`, `epoch`
and a unique `request` (1–64 ASCII alphanumerics, underscore or hyphen).
Actors: `prime`, `worker-1`, `worker-2`. An identical committed request
replays its original receipt without another mutation. Reuse with different
content fails. A receipt is history, not a live claim. Any old epoch is
invalid after restore. All task operations other than claim and confirm
require `task` and the **current** opaque `lease` returned by claim;
claim and confirm require `task` only in addition to their listed fields.
Do not infer a role from ownership of a directory.

| Operation | Required data and effect |
|---|---|
| plan | Prime; `tasks` array as below. Reject cycles, unknown dependencies, duplicate IDs and self-review atomically. |
| claim | Planned owner; require ready dependencies, no active claim for this owner and no equal or ancestor/descendant path collision. Return `lease`, `generation`, `expires_ms`. |
| heartbeat | Owner; renew an unexpired lease only, update heartbeat, not progress. |
| progress | Owner; `next` nonblank concise synthetic text. Keep progress separate from liveness. |
| checkpoint | Owner; `sha` full Git commit. Bind the exact tree and fixture content, reject a wrong parent or out-of-scope diff. One immutable check target per generation. |
| verify | Owner; `sha` must match checkpoint. Run only the fixed check outside the write lock; record `outcome`, `evidence` digest, `attempt` and `retry_after_ms`. Status may be RUNNING during the test. |
| review | Named reviewer; `sha`, `evidence` and `decision` (approve or reject). Require current passing result and scope. If a prior failure exists, also supply `ack` equal to `first_failure`. A rejection blocks; approval marks DONE once. |
| reconcile | Prime; after expiry only, `observed:"isolated"` means operator has fenced and checked the previous worker. Preserve the last staged digest and evidence. No automatic reissue. Subsequent claim must use a higher generation. |
| seal | Prime; only after at least one DONE. Freeze writes, save a checked local backup and evidence. Return sealed `head`. Do not use a live source as a backup. |
| confirm | In HOLD after restore only; original independent reviewer for a formerly DONE task supplies `sha` and prior `evidence`. Re-run the fixed check and verify the same revision. All required confirmations precede resumption. |

Example `tasks` element (replace the SHA with the synthetic main commit):

```json
{"id":"A","owner":"worker-1","reviewer":"worker-2","paths":["fixture/a.json"],"deps":[],"base":"0000000000000000000000000000000000000000"}
```

Use IDs like `A`, `B` or `W02-A`. A path binds a complete repo-relative
name or directory prefix. Primary check input: first path, which must be
a JSON file under `fixture/`. Other paths may be directories under the same
root. The task carries W02, NFR-09, acceptance-v1 and fixed runner
`fixture-v1`; there is no option to change the evaluator from a request.

Task snapshots include `state`, `owner`, `reviewer`, `paths`, `deps`, `base`,
`generation`, `lease`, `expires_ms`, `expired`, `heartbeat_ms`, `progress_ms`,
`next`, `checkpoint`, `tested`, `evidence`, `first_failure`, `attempt` and
`retry_after_ms`. A missing SHA, lease or evidence is null. States: READY
(not necessarily eligible), CLAIMED, CHECKPOINTED, RUNNING, RETRY, REVIEW,
BLOCKED, DONE. Expired work remains reserved until checked reconciliation.
A retained checkpoint alone never gives a new generation approval.

## Fixed checks and controlled faults

The test reads exactly the committed primary fixture, not a worktree:

```json
{"quantity":2,"unit_fils":125,"total_fils":250}
```

Positive integers, quantity 1–9, unit price 1–9999, no extra fields.
Verify the product using exact integers. A wrong total yields FAIL and
BLOCKED, never a retry. A PASS enters REVIEW. Test runner errors do not
grant a passing result. The first failed evidence digest stays in
`first_failure`. Retry a proven synthetic TIMEOUT only, via a **new**
verify request on the same target at or after the returned deadline;
no more than two retries after the first attempt. A replay never consumes
another attempt. Missing output or uncertainty needs reconciliation.
The task fixture is an arithmetic probe, not a payment or an order.

Only in a manual disposable rehearsal, append one fault flag to the CLI
after STATE. Use a fresh request each time. Never interrupt a real actor:

- `--fault before-commit` or `--fault after-commit` on claim: terminate
  the disposable CLI before commit or after commit before acknowledgment.
  Replay the same request without a fault; at most one claim may exist.
- `--fault runner-exit` on verify: exit the disposable CLI after committing
  RUNNING. No test receipt or approval. Age the lease, reconcile and resume.
- `--fault timeout` on verify: the fixed test child exceeds a short limit.
  A real child timeout must be recorded. This flag cannot force success.

A worker-interruption test should use its own synthetic wrapper process,
stop it after an acknowledged claim or checkpoint, then start a **new**
interpreter. Do not use an actual agent as a crash probe.

## Transfer and recovery

Issue `{"op":"restore","source":"/absolute/sealed/state","expected_head":"..."}`
to a **new**, absent STATE. Require a valid sealed source, matching
operator-held digest, Git base, evidence hashes and transfer fence.
Do not permit a second writable restoration of the same sealed source.
The destination uses a distinct epoch and returns `epoch`. No old lease
or old receipt can authorize new work. Resume only after the designated
reviewers have confirmed the prior completed tasks. No new claims in HOLD.
Unfinished work needs a new generation and explicit prior isolation;
restore is under operator supervision with the prior writer fenced.

Keep the first outcome, command, interpreter, run identity, content hashes,
timings and limitations. Do not publish ledgers, test output, absolute
workspaces, credentials, synthetic repos or unredacted artifacts. The
[review gates](../10-verification.md) still apply. A successful local
transfer does not prove private off-host durability or hosted failover.

## Recovery amendment 1.1 · previous evidence remains under protocol 1

The [original protocol](https://github.com/yamanradwan1-rgb/JIWAR/blob/b97dfcdc2cd98295d49d6fd05476420c5f10370d/docs/autonomy/evidence/W02-contract.md)
is preserved. The original check, timing, denial and review obligations
still apply. This amendment makes two existing field meanings explicit,
adds missing-source protection and tests supervisor loss during confirmation.
It does not admit old test results under a changed evaluator. Use fresh,
independent runs on the new source. Keep the first failures for comparison.

1. `attempt` counts committed `verify:start` records for the **task** across
   all generations, including a worker that disappears and an unreviewed
   PASS that expires. A fourth start is never allowed. After checked
   reconciliation, `last_checkpoint` retains the prior commit SHA; the
   active `checkpoint`, `tested` and `evidence` fields clear. A fresh claim
   alone cannot authorize a test without a new checkpoint. Earlier events
   and indexed artifacts are not removed.
2. The synthetic main commit is not sufficient to verify a completed
   dependency. Require the recorded commits, trees and changed blobs to
   resolve in the operator-held Git object store. Refuse a status or
   dependent claim when that source is unavailable. Supplying another
   repository with the same main but without the exact candidate must fail.
3. A manual fixture may invoke `confirm` with `--fault confirm-exit` to
   terminate the test process after the durable start, never to force a
   passing result. Confirmation is separate from the original verify
   attempt count. During this check the task retains its prior DONE result,
   exposes an independent `lease` and `expires_ms` on the task, increments
   `confirm_attempt`, and the whole destination stays in HOLD.
4. If the confirmation stops, require expiry at 60,000 ms and explicit
   Prime `reconcile` on this new lease after isolation. Retain the first
   `confirm_interruption` digest and the earlier approved evidence. Only
   the originally designated reviewer may confirm again. After the third
   interrupted confirmation is reconciled, mode is QUARANTINED with
   `blocked_reason: CONFIRM_ATTEMPTS`; no fourth start or new claim.
   A completed negative confirmation also quarantines the destination.
   The supervised hold is not an active job or approval of the new state.

## Source closure amendment 1.2 · require the complete baseline

All earlier scenarios remain mandatory. Reproduce them on the new policy,
not on an old ledger. Keep first failures and store each run separately.

A valid baseline needs more than an unchanged ref and a valid candidate.
At initialization, before accepting a checkpoint and when opening a ledger,
check the content and links of the small, local synthetic Git database.
The baseline commit, its nested trees, unchanged blobs and every recorded
candidate must be present and intact. On any omission or corruption, refuse
the affected operation without a success receipt or new reservation. Do
not fetch, repair, reinitialize or silently replace the source. A read
must not modify the Git repository or task database.

In a disposable test only, preserve an original object separately, exercise
the failure, compare the ledger bytes, then restore the original and prove
a single eligible claim. Include an intact control. This whole-store check
is specific to the tiny supervised fixtures. It is not the verification
strategy for real project histories or an availability guarantee.

## Recovery amendment 1.3 · closed generations, finite clocks and HOLD

[Original review return](https://github.com/yamanradwan1-rgb/JIWAR/blob/e951c1a68e15e0c71d52686426b001b999c1871f/docs/autonomy/memory/worker-1/review.md).
Preserve all earlier controls. No previous success transfers to this policy.

- An isolated reconciliation of expired execution always clears
  `checkpoint`, `target`, `tested`, `evidence`, `active_run` and `lease`,
  including terminal BLOCKED after three starts. Keep `last_checkpoint`,
  indexed artifacts, receipts, generations, attempt count and any
  `first_failure`. A failed test with a current result is distinct from an
  expired generation. An earlier successful receipt is still history only.
- Manual ticks are exact integers from zero through 2^53−1. A claim,
  extension, confirmation or seal that would require an expiry outside
  that range must fail with CLOCK before accepting the change. The final
  representable expiry is legal. Never book another attempt if even a new
  lease after expiry cannot reach its retry deadline. Preserve the timeout
  proof. Where no valid new lease fits, reconciliation ends in BLOCKED or
  confirmation quarantine with CLOCK_LIMIT, not an unreachable reservation.
  Attempts already exhausted retain their more specific reason. Projected
  status cannot offer a claim that cannot fit. This is a manual test-clock
  boundary, not a guarantee of trusted time on another machine.
- In HOLD a live confirmation occupies the **reviewer** and all reserved
  paths. An interrupted one remains fenced, including after expiry until
  checked reconciliation. Reject another task's confirmation with CONFLICT
  for the same reviewer or overlapping paths, including directory prefixes.
  Do not consume its attempt. A distinct reviewer and disjoint paths can
  proceed. Keep the entire destination on hold until all confirmations pass.
  An unfinished execution from the old epoch has an already-expired
  reconciliation token, not a new executable lease.

The single author entry now loads a local test-only
[edge module](../../../tooling/supervisor/recovery_edges.py). The ordered
source list includes ten Python files; the runtime fingerprint covers the
eight execution modules. Keep the exact external probe versions separate.
